# The AI in Hire-Hub

What is a neural network here, what is a simple rule, and how well it works.

| Feature | What it is |
| --- | --- |
| Search by meaning | Neural network |
| "Your own words" in the match score | Neural network |
| Similar jobs | Neural network |
| Skills from a text or resume | Neural network, together with a word list |
| Rest of the match score, skill advice | Fixed rules and arithmetic |
| "within 2 km, part-time" in a search | Rules |
| Refusing jobs that ask for a fee | Rules |
| Voice search | The speech service of the browser, not part of Hire-Hub |

## The model

[all-MiniLM-L6-v2](../models/minilm/README.md) is a small transformer. It reads a sentence and returns 384 numbers, called an embedding. Texts with a similar meaning get similar numbers, even without a common word. Two texts are compared with the dot product.

It was trained by the sentence-transformers project, **not for Hire-Hub and not by us**. It runs inside the Node.js server with ONNX Runtime. There is no key, no cost, and no text leaves the server. If the model cannot start, the app compares words instead.

## Search by meaning

1. Rules take out filters such as the distance.
2. The rest of the sentence becomes an embedding.
3. Each nearby job already has one: the average of its title with skills, and its description.
4. Jobs with the searched words come first. Then come jobs with a similarity of at least 0.28 that also reach 75% of the best job. The page marks them "Similar meaning".

### Results

30 searches that avoid the words of the job, such as "house electrics" for the electrician. For 26 of them a right job exists, and the first three rows count only these. For the other 4 no job fits. The two limits were chosen with 15 other searches.

| | Words only | Words and meaning |
| --- | --- | --- |
| First result is right | 2 of 26 (8%) | **22 of 26 (85%)** |
| Right jobs found at all | 8% | **79%** |
| Results that are right | 100% | 76% |
| Nothing shown when no job fits | 4 of 4 | **1 of 4** |

It also shows the weak side. A search for "train driver" gives the van driver, and "coding" finds nothing. A search by meaning rarely says "no".

## Skills from a text or resume

Named skills are found with a word list. Each sentence is also compared with one example sentence per skill, such as "I looked after sick or old people" for patient care. The app shows the sentence as proof, and nothing is added without a tap.

With 19 sentences that do not name the skill: a right skill in 11 of 14, all 11 suggestions right, and no suggestion for the 5 sentences without a skill.

A resume PDF is read in a separate thread with limits on time and memory. The file is not saved. Scans and photos cannot be read.

## How far to trust these numbers

The tests are small. They were written for this demo, with the AI coding assistant, in English, and with 24 invented jobs. They show that the idea works and where it fails. They do not show how it does with real people. The match score itself was not measured, because that needs real hiring decisions.

Repeat it with `npm run eval`. Add `-- --show` to see every search, or `-- --tune` to see how the limit was chosen.
