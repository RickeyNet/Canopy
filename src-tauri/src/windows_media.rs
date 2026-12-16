//! Windows media transport controls. Only ever target the exact session picked in Focus,
//! not the system's current player (which may have changed to a call or video).
use std::sync::{LazyLock, mpsc};
use std::time::Duration;
use tauri::async_runtime::{Sender, channel};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Win32::System::WinRT::{RO_INIT_MULTITHREADED, RoInitialize, RoUninitialize};

#[derive(serde::Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Request {
    List,
    Control { player: u32, action: Action },
    Sync { player: Option<u32>, until: Option<u64> },
}

#[derive(serde::Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Play,
    Pause,
    Next,
    Previous,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Player {
    id: u32,
    app: String,
    title: String,
    artist: String,
    playing: bool,
    can_play: bool,
    can_pause: bool,
    can_next: bool,
    can_previous: bool,
}

type Track = (String, String);

fn track(session: &Session) -> Track {
    let props = session.TryGetMediaPropertiesAsync().and_then(|op| op.join()).ok();
    let title = props.as_ref().and_then(|p| p.Title().ok()).unwrap_or_default();
    let artist = props.and_then(|p| p.Artist().ok()).unwrap_or_default();
    (title.to_string(), artist.to_string())
}

fn describe(id: u32, session: &Session) -> windows::core::Result<Player> {
    let info = session.GetPlaybackInfo()?;
    let controls = info.Controls()?;
    let (title, artist) = track(session);
    Ok(Player {
        id,
        app: session.SourceAppUserModelId()?.to_string(),
        title,
        artist,
        playing: info.PlaybackStatus()? == Status::Playing,
        can_play: controls.IsPlayEnabled()?,
        can_pause: controls.IsPauseEnabled()?,
        can_next: controls.IsNextEnabled()?,
        can_previous: controls.IsPreviousEnabled()?,
    })
}

fn control(session: &Session, action: Action) -> windows::core::Result<bool> {
    match action {
        Action::Play => session.TryPlayAsync(),
        Action::Pause => session.TryPauseAsync(),
        Action::Next => session.TrySkipNextAsync(),
        Action::Previous => session.TrySkipPreviousAsync(),
    }?
    .join()
}

#[derive(Default)]
struct Follow {
    player: Option<u32>,
    until: Option<u64>,
    paused_by_us: Option<Track>,
}

impl Follow {
    // Starting a timer alone must never start a user's paused music. Only the player
    // that accepted our pause may get a resume, and only once.
    fn change(&mut self, player: Option<u32>, until: Option<u64>) -> Option<Action> {
        if self.player != player {
            self.paused_by_us = None;
            self.until = None;
            self.player = player;
        }
        let running = self.until.is_some();
        self.until = player.and(until);
        match (running, self.until.is_some()) {
            (true, false) => Some(Action::Pause),
            (false, true) if self.paused_by_us.is_some() => Some(Action::Play),
            _ => None,
        }
    }
}

#[derive(Default)]
struct Players {
    manager: Option<Manager>,
    sessions: Vec<(u32, Session)>,
    next_id: u32,
    follow: Follow,
}

type Reply = Result<Vec<Player>, &'static str>;
const UNAVAILABLE: &str = "Windows media controls are unavailable.";
const FAILED: &str = "The player didn't accept the media command.";

impl Players {
    fn refresh(&mut self) -> windows::core::Result<()> {
        if self.manager.is_none() {
            self.manager = Some(Manager::RequestAsync()?.join()?);
        }
        let sessions = self.manager.as_ref().unwrap().GetSessions()?;
        let mut live = Vec::new();
        for session in sessions {
            // Keep distinct ids even for two sessions with the same app name.
            let id = match self.sessions.iter().find(|(_, s)| s == &session) {
                Some((id, _)) => *id,
                None => {
                    self.next_id += 1;
                    self.next_id
                }
            };
            live.push((id, session));
        }
        self.sessions = live;
        Ok(())
    }

    fn handle(&mut self, request: Request) -> Reply {
        let (id, action, automatic) = match request {
            Request::List => {
                self.refresh().map_err(|_| UNAVAILABLE)?;
                return Ok(self
                    .sessions
                    .iter()
                    .filter_map(|(id, s)| describe(*id, s).ok())
                    .collect());
            }
            Request::Control { player, action } => (player, action, false),
            Request::Sync { player, until } => {
                let until = until.filter(|t| *t > super::now_ms());
                let Some(action) = self.follow.change(player, until) else {
                    return Ok(vec![]);
                };
                (player.ok_or(UNAVAILABLE)?, action, true)
            }
        };
        // A manual command or a failed resume cancels any pending automatic resume.
        let paused = self.follow.paused_by_us.take();
        self.refresh().map_err(|_| UNAVAILABLE)?;
        let (_, session) = self
            .sessions
            .iter()
            .find(|(n, _)| *n == id)
            .ok_or("Choose a connected player.")?;
        let mut remember = None;
        if automatic {
            let status = session
                .GetPlaybackInfo()
                .and_then(|i| i.PlaybackStatus())
                .map_err(|_| FAILED)?;
            match (&action, status) {
                (Action::Pause, Status::Playing) => remember = Some(track(session)),
                // Browsers in particular may reuse a session for different media during a break.
                (Action::Play, Status::Paused) if paused == Some(track(session)) => (),
                _ => return Ok(vec![]),
            }
        }
        if !control(session, action).map_err(|_| FAILED)? {
            return Err(FAILED);
        }
        self.follow.paused_by_us = remember;
        Ok(vec![])
    }
}

// Keep the manager on one WinRT apartment. Waiting for a player never blocks the UI or
// notification clock. Check the deadline here too: a minimised webview can miss its tick.
type Job = (Request, Sender<Reply>);
static WORKER: LazyLock<mpsc::Sender<Job>> = LazyLock::new(|| {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        // SAFETY: this dedicated thread balances its own successful WinRT initialisation.
        if unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.is_ok() {
            run(rx);
            unsafe { RoUninitialize() };
        }
    });
    tx
});

fn run(rx: mpsc::Receiver<Job>) {
    let mut players = Players::default();
    loop {
        let job = if let Some(end) = players.follow.until {
            let remaining = end.saturating_sub(super::now_ms());
            if remaining == 0 {
                let _ = players.handle(Request::Sync {
                    player: players.follow.player,
                    until: None,
                });
                continue;
            }
            match rx.recv_timeout(Duration::from_millis(remaining.min(1000))) {
                Ok(job) => job,
                Err(mpsc::RecvTimeoutError::Timeout) => continue,
                Err(_) => return,
            }
        } else {
            let Ok(job) = rx.recv() else { return };
            job
        };
        let _ = job.1.blocking_send(players.handle(job.0));
    }
}

#[tauri::command]
pub async fn windows_media(request: Request) -> Reply {
    let (tx, mut rx) = channel(1);
    WORKER.send((request, tx)).map_err(|_| UNAVAILABLE)?;
    rx.recv().await.ok_or(UNAVAILABLE)?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_resume_a_successfully_paused_player_once() {
        let mut f = Follow::default();
        assert_eq!(f.change(Some(1), Some(100)), None);
        assert_eq!(f.change(Some(1), None), Some(Action::Pause));
        assert_eq!(f.change(Some(1), Some(200)), None); // no successful pause
        assert_eq!(f.change(Some(1), None), Some(Action::Pause));
        f.paused_by_us = Some(Track::default());
        assert_eq!(f.change(Some(1), None), None); // webview tick after native deadline
        assert_eq!(f.change(Some(1), Some(300)), Some(Action::Play));
        assert_eq!(f.change(Some(1), Some(300)), None);
    }

    #[test]
    fn detaching_or_switching_cancels_automatic_control() {
        let mut f = Follow {
            player: Some(1),
            paused_by_us: Some(Track::default()),
            until: None,
        };
        assert_eq!(f.change(Some(2), Some(200)), None);
        assert_eq!(f.change(None, None), None);
        assert_eq!(f.until, None);
        assert_eq!(f.paused_by_us, None);
    }
}
