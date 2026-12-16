/** The short how-to under each tab's and sub-tab's title. All the wording is here; "Hide tips" turns it off. */
export const TIPS = {
  today: "See what to study next and check off today's quests. Press Log session when you finish studying.",
  focus: "Pick what you're working on, then start the timer. Open Music below Settings to listen anytime or follow the timer.",
  learn: "Everything about what you are studying. Pick a cert or course in Viewing, then use the sub-tabs.",
  /** Learn before anything is being studied: there is no Viewing list and only the skill tree. */
  learnStart: "Everything about what you are studying. Open Start something, or click a cert in the skill tree, to begin.",
  /** Learn with only a degree pursued: no Viewing list. */
  learnDegree: "Your degree plan and the skill tree. Start a cert or course in Start something to see its blueprint, sources and history here too.",
  skills: "See your certs and coding courses in one tree. Click a cert to study it, or a course to tick off chapters.",
  catalog: "Find a cert, course or path and start it. Open a group, or search; what you already study opens its blueprint.",
  degree: "Follow your college degree course by course. Set each course's status, add your terms, and set a target graduation date.",
  blueprint: "See every topic on the exam, or every chapter in the course. Rate topics or tick chapters as you learn them.",
  sources: "List the courses, practice exams and labs you use. Link their sections to your topics or chapters.",
  history: "Look back at your study time and past sessions. Edit or delete a session you logged by mistake.",
  work: "Keep job tasks, written procedures and home to-dos here. Pick a sub-tab.",
  tasks: "Group your job tasks into projects. Add a task, then press Start focus to time it.",
  procedures: "Import one procedure or a folder of notes. Open a runbook to follow it step by step.",
  personal: "Keep a list of things to do at home. Add one, then tick it when it is done.",
  profile: "See your level and trophies. Add, switch or stop the certs, courses and degree you study.",
  help: "Get updates, read what changed, report a problem or look something up. Press F1 to open Help from anywhere.",
  settings: "Change how the app looks and works, set up the coach, and back up your data.",
} as const;

export type TipId = keyof typeof TIPS;
