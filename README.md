# Hire-Hub

Find jobs, internships and walk-in interviews within a few kilometres of home, with a search that understands meaning. The AI runs on your own computer, without a key.

![Start page with road stones that show how far each job is](docs/screenshots/home.png)

## The problem

Large job portals are made for companies. The shop around the corner, the clinic or the delivery office rarely posts there, so people nearby never hear about the work. Applying is also slow: forms, waiting, and no answer.

## What it does

**For people who look for work**

- **Jobs by distance.** Search from your home, an area of the city or your current position, on a list and on a street map.
- **Search by meaning (AI).** "repair smartphones" finds the Mobile Repair Trainee. Parts such as "within 2 km" or "part-time" become filters. You can also speak.
- **Skills from a resume (AI).** Upload a PDF. The app suggests skills and shows the sentence each one comes from.
- **Match score with reasons.** Points for skills, distance, type of work and your own text, and the skills that are missing.
- **What to learn next.** Which new skill would lift your scores the most, and for which jobs.
- **Walk-in radar.** Who holds interviews near you, in the real direction and distance. Take a token to know your place in the queue.
- **Apply in one tap**, save jobs and follow the status.

**For shops and companies**

- **Post a job in one short form.** Skills are suggested from the text (AI).
- **Applicants sorted by match,** with status, walk-in queue and notes.
- **Live chat** with people who applied, with a "seen" mark.

**Safety**

- Jobs that ask workers for a registration fee or deposit are refused.
- Employers see how far away a person lives, never the place or the email.
- Resumes are read once and not saved. An account can be deleted with all its data.

| Walk-in radar | Match score |
| --- | --- |
| ![Radar](docs/screenshots/radar.png) | ![Job page](docs/screenshots/job.png) |
| **Applicants and queue** | **Chat** |
| ![Applicants](docs/screenshots/applicants.png) | ![Chat](docs/screenshots/chat.png) |
| **Search by meaning** | **Profile with resume reader and advice** |
| ![Search for repair smartphones](docs/screenshots/search.png) | ![Profile](docs/screenshots/profile.png) |

## Start it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is no database to install and no key to request.

**Windows:** download the project and double-click `Start_HireHub.bat`.

**Any system:**

```bash
git clone https://github.com/karthiithanikonda/Hire-Hub.git
cd Hire-Hub
npm install
npm run build
npm start
```

Open <http://localhost:4300>. The start page has two buttons to try it as a job seeker or as a shop owner. To see the live chat, open one of them in a private window.

| Demo account | Password |
| --- | --- |
| seeker@demo.hirehub.local | hirehub-demo |
| shop@demo.hirehub.local | hirehub-demo |

All people, businesses and jobs in the demo are invented. The positions of the areas in Guntur are approximate. `npm run reset` brings the demo data back. Stop Hire-Hub before you run it.

## Technology

| Part | Used |
| --- | --- |
| Website | React 19, React Router, Vite, Leaflet with OpenStreetMap |
| Server | Node.js, Express 5, Socket.IO, Zod |
| AI | all-MiniLM-L6-v2 sentence embeddings, ONNX Runtime |
| Database | SQLite, built into Node.js |
| Tests | Node.js test runner, ESLint, GitHub Actions |

The hackathon plan named MongoDB, Google Maps and a Python model. This version uses SQLite and OpenStreetMap, so it runs with one command and without paid keys. The language model runs inside the Node.js server, so there is no second program to start.

## How the match score works

| Part | Points | Rule |
| --- | --- | --- |
| Skills | 40 | Full points for the same skill, 40% for a related one. "ReactJS" and "React" count as one skill |
| Distance | 20 | All points up to 1 km, half at the edge of your range, none at twice the range |
| Type of work | 15 | Full-time, part-time, internship or freelance, as you chose |
| Your own words | 25 | How close your text is to the job in meaning, measured by the language model |

This is a content-based recommender. The language model behind "Your own words" is a trained neural network made by others. The weights are fixed by hand, because there is no hiring data to learn them from.

## How good is the AI?

Tested with 30 searches that avoid the words of the job. For 26 of them a right job exists, for 4 none does:

| | Words only | Words and meaning |
| --- | --- | --- |
| First result is right | 2 of 26 (8%) | **22 of 26 (85%)** |
| Nothing shown when no job fits | 4 of 4 | **1 of 4** |

The test is small and written for this demo. [The AI in Hire-Hub](docs/AI.md) has the method, the failures and the resume reader. Simple words: [How it works](docs/HOW_IT_WORKS.md).

## Tests

```bash
npm test
npm run eval
npm run lint
npm run bench
```

33 tests start the real server and check search, AI, scores, accounts, access rules, tokens and live chat. In a speed test with 5,000 jobs, a search with scores for 255 nearby jobs took 10 ms (median, on the development computer).

## Limits

- Distance is a straight line, not the road.
- The search and the resume reader understand English only.
- The search by meaning often shows the nearest job even when nothing really fits.
- Voice search needs a browser with a speech service, such as Chrome. That service may send the sound to the browser's maker.
- There is no email check, password reset or proof that a business is real. These are needed before real people use it.
- The street map needs the internet. OpenStreetMap's free map server is fine for a demo, not for heavy use.

## Next steps

- Telugu and Hindi
- Check of employers
- Weights learned from data, once there are real applications to learn from

## About this project

Hire-Hub began as a concept by team **Code Foreg** for a hackathon in March 2026. The team made the idea, the features and the presentation. No code from that time is in this repository. This version was built in December 2026 from those slides, with an AI coding assistant.
