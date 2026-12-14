# Exam readiness

Every cert you study has an **exam readiness** meter: an estimate of the score you would get if you sat the real exam today. It is on the cert's card on **Today** and at the top of **Learn > Blueprint**.

## What the meter shows

- **The estimate**, as a percentage, with a margin (for example 72% ±12).
- **A band**: **Not ready** under 60%, **Getting close** from 60% to 74%, **Likely ready** from 75%.
- **How sure it is**: low, medium or high certainty. With little evidence the margin is wide and the certainty low.
- **The 3 topics holding it back**, each with **Quiz me** to start a short practice test on it.

## How it is worked out

Each blueprint topic gets a mastery from 0 to 100%. Its evidence is mixed, each piece with a weight:

| Evidence | What it counts as | How much it weighs |
| --- | --- | --- |
| Nothing yet | 25%, a guess on a four-choice question | A little, always |
| Your rating (0 to 5) | 20% for 0 up to 90% for 5 | Some: a rating alone can't make you Likely ready |
| Quiz accuracy on the topic | Your share of right answers | More with every question, less as quizzes get older (half as much after 3 weeks) |
| The latest practice exam | The score of the topic's domain | A lot when fresh, half as much after a month |

Readiness is the topics' mastery weighted by each domain's share of the exam, so a weak topic in a 25% domain costs more than one in a 10% domain. The topics holding it back are the ones costing the most points.

Certainty grows with the evidence behind each topic: ratings alone give low certainty, quizzes and a recent practice exam raise it.

## Practice exam suggestions

A practice test on a few topics can't measure the whole exam. The meter suggests a **full practice exam** when:

- the estimate first reaches about 75% (and your last practice exam, if any, scored under 75%), or
- 14 or more days have passed since your last practice exam while you are still studying the cert.

The suggestion links the practice exam the cert's pack names (Boson ExSim for most Cisco certs) and lists the steps to bring its results in. For Boson ExSim:

1. Take a full exam in Simulation mode.
2. Open the score report and its **Category Breakdown** tab.
3. Copy the whole category list, or take a screenshot of it.
4. In Canopy press **Log practice exam**, paste the list into **Import score report** (or choose the screenshot), check the scores and save.

See [Logging study, XP, streaks and quests](Logging-study-XP-streaks-and-quests) for the Log dialog.

## Correcting the estimate

When you log a practice exam with a score, Canopy compares it with what the meter predicted just before. The dialog shows both. It then works out how far your ratings and quizzes alone were off and adjusts them by that many points from then on (at most 25 either way), separately for each cert. The practice exam's domain scores also count directly, as above.

Editing or deleting that practice exam works the correction out again from your latest remaining one.

## The AI coach

The coach's prompts include the estimate, its band and certainty, the topics holding it back and your last practice exam's predicted and actual scores. See [AI coach setup](AI-coach-setup).
