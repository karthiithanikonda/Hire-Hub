# How Hire-Hub works

A short explanation in simple words, useful before a demo or an interview.

## In 30 seconds

Hire-Hub helps people find work close to home. A job seeker gives an area and some skills. The app shows nearby jobs, how far each one is and a match score with reasons. A small language model compares the meaning of texts, so the words do not have to be the same. Shops post jobs, hold walk-in interviews with tokens, and chat with applicants live.

## The parts

```
Browser (React)  -- HTTP -->  Server (Express)  -->  SQLite file
       ^                            |
       +------ Socket.IO -----------+   live chat and news
```

| Folder | What is inside |
| --- | --- |
| `client/src` | The website. One file per page in `pages` |
| `server/app.js` | All API routes |
| `server/rules.js` | Checks of everything a user sends |
| `server/auth.js` | Passwords and sign-in |
| `server/ai.js` | The language model |
| `server/skillReader.js` | Skills from a text or resume |
| `shared` | Distance, match score, skills and sentence search |
| `test` | Automatic tests, and the measurement of the AI in `test/eval` |

## What happens in a search

1. The browser sends the position, the range and the sentence.
2. `shared/query.js` turns the sentence into filters with simple rules.
3. The database returns only jobs in a square around the person. This is fast, because of an index.
4. The haversine formula gives the exact distance on the round earth. Jobs outside the circle are dropped.
5. The language model compares the meaning of the search with each job. Jobs that are too far in meaning are dropped.
6. `shared/match.js` gives each job a score.
7. The list is sorted and sent back.

## The match score with an example

Asha knows JavaScript and React and wants an internship within 5 km. The Software Intern job is 2 km away and asks for JavaScript, React and Git.

- **Skills, 32 of 40:** two skills are the same. Git is related, so it counts 40%. (1 + 1 + 0.4) / 3 = 0.8, and 0.8 × 40 = 32.
- **Distance, 18 of 20:** 2 km is close, but more than the 1 km that gives all points.
- **Type, 15 of 15:** she wants an internship.
- **Words, 25 of 25:** she writes that she builds websites with React. The job says "build screens in React". The meaning is very close.

Together that is 90%.

## The AI in simple words

The language model turns a sentence into 384 numbers. Think of it as a point on a very large map. "Repair smartphones" and "change phone screens" land close together. "Cook breakfast" lands far away. The app looks for the closest points.

These numbers are called an **embedding**. The model is a **transformer**, the same kind of network as in chatbots, but much smaller. It cannot write text. It only places sentences on the map.

## Questions you may be asked

**What is AI here, and what is not?** The search by meaning, the similar jobs, part of the match score and the skill suggestions use a neural network. The distance, the filters, the skill advice and the fee check are normal code. The table in [AI.md](AI.md) lists it.

**Did you train the model?** No. It is all-MiniLM-L6-v2, a free model by the sentence-transformers project. The work here was to choose it, make it smaller, run it in the server, combine it with a word search, and measure it.

**How did you make it smaller?** By quantization. Each weight is stored in 8 bits instead of 32. The file went from 90 MB to 23 MB, and the results stayed almost the same.

**Why not ChatGPT or Gemini?** They need a key and the internet, can cost money, and would receive people's resumes. This model is free, private and takes about 10 ms for a short text on the development computer.

**How do you know that it works?** With 26 test searches that avoid the job's words, the first result was right in 22 (85%), against 2 (8%) for words only. In 4 more searches no job fits. The limits were chosen with other searches, so the test is fair. But it is small, and written for the demo.

**Where does it fail?** When no job fits, it often still shows the nearest one: "train driver" gives the van driver. And "coding" finds nothing.

**Why SQLite?** It is one file and needs no setup, which suits a demo. For many servers at once, PostgreSQL would be the next step.

**Can two people get the same token?** No. The number is given inside a database transaction, and the database also refuses a second token with the same number.

**How are passwords stored?** As a scrypt hash with a random salt. The sign-in cookie cannot be read by scripts, and the database keeps only a hash of it.

**How does the chat know who may read?** The server checks for every request that the person is one of the two in the chat. Live messages go only to these two.

**What was the hardest part?** Say what was hard for you. Good places to look are the token queue, the live updates and the score.

**What would you improve?** See "Limits" and "Next steps" in the README.

## A two-minute demo

1. Start page: point at the road stones with the distances.
2. Search "repair smartphones". No job has these words, but the right one is found.
3. "Try it as a job seeker": open Software Intern and explain the score. In the profile, let it read a resume.
4. Open the radar and take a token for a walk-in.
5. In a private window, "Try it as a shop owner": the person is in the queue. Write a message and show both windows side by side.
