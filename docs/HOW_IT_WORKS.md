# How Hire-Hub works

A short explanation in simple words, useful before a demo or an interview.

## In 30 seconds

Hire-Hub helps people find work close to home. A job seeker gives an area and some skills. The app shows nearby jobs, how far each one is and a match score with reasons. Shops post jobs, hold walk-in interviews with tokens, and chat with applicants live.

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
| `shared` | Distance, match score, skills and sentence search |
| `test` | Automatic tests |

## What happens in a search

1. The browser sends the position, the range and the sentence.
2. `shared/query.js` turns the sentence into filters with simple rules.
3. The database returns only jobs in a square around the person. This is fast, because of an index.
4. The haversine formula gives the exact distance on the round earth. Jobs outside the circle are dropped.
5. `shared/match.js` gives each job a score.
6. The list is sorted and sent back.

## The match score with an example

Asha knows JavaScript and React and wants an internship within 5 km. The Software Intern job is 2 km away and asks for JavaScript, React and Git.

- **Skills, 36 of 45:** two skills are the same. Git is related, so it counts 40%. (1 + 1 + 0.4) / 3 = 0.8, and 0.8 × 45 = 36.
- **Distance, 22 of 25:** 2 km is close, but more than the 1 km that gives all points.
- **Type, 15 of 15:** she wants an internship.
- **Words, 10 of 15:** her text and the job share rare words such as "React".

Together that is 83%.

**TF-IDF** gives rare words more weight. "Tally" says a lot about a job, "good" says little. **Cosine similarity** compares the two texts as directions: the more important words they share, the closer to 1.

## Questions you may be asked

**Is it AI?** It is a content-based recommender with a text comparison. It is not a trained model. A trained model needs data about who was hired, and a new platform has none. The score can explain each point, which a trained model often cannot.

**Why SQLite?** It is one file and needs no setup, which suits a demo. For many servers at once, PostgreSQL would be the next step.

**Can two people get the same token?** No. The number is given inside a database transaction, and the database also refuses a second token with the same number.

**How are passwords stored?** As a scrypt hash with a random salt. The sign-in cookie cannot be read by scripts, and the database keeps only a hash of it.

**How does the chat know who may read?** The server checks for every request that the person is one of the two in the chat. Live messages go only to these two.

**What was the hardest part?** Say what was hard for you. Good places to look are the token queue, the live updates and the score.

**What would you improve?** See "Limits" and "Next steps" in the README.

## A two-minute demo

1. Start page: point at the road stones with the distances.
2. Search "part-time work within 2 km" and show how it was understood.
3. "Try it as a job seeker": open Software Intern and explain the score.
4. Open the radar and take a token for a walk-in.
5. In a private window, "Try it as a shop owner": the person is in the queue. Write a message and show both windows side by side.
