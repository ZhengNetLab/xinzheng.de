---
title: "Response or Uplift? Testing How Reliably LLMs Translate a Marketing Question"
series: "Human–AI Collaboration in an Uplift Project"
part: "1.1 — From business question to analytical question"
category: Research
summary: "Three language models tackle the same ad-targeting question. A randomized test changes how they frame it."
lang: en
experiment_start_date: "2026-12-05"
experiment_end_date: "2026-12-06"
---

# Response or Uplift? Testing How Reliably LLMs Translate a Marketing Question

*Human–AI Collaboration in an Uplift Project, Part 1.1*

**TL;DR**

- The first step of an uplift project is turning "our ad budget is limited, who should we target?" into the right analytical question. The usual trap is to answer "who is most likely to buy?" (a response model) instead of "who buys *because of* the ad?" (an uplift model).
- I gave that one-line question to three current LLMs (GPT, Gemini, DeepSeek), ten times each. **GPT framed it as an incrementality problem 10 out of 10 times. DeepSeek never did (0/10). Gemini never led with it (0/10), though it mentioned the idea in passing 4 times.**
- Each model was almost perfectly consistent with itself. The disagreement was entirely *between* models. Asking one model ten times would have told me nothing about whether its framing was right.
- Adding a single paragraph of context ("we already ran a randomized test with a treatment and a control group") moved all three models to uplift, 30 out of 30. With that context, two of them reproduced almost exactly the plan my project actually followed, including one of its untested assumptions.
- My takeaway for this step: the model choice matters less than the context you give it, and repeating a question is not a reliability check. Asking several models is.

---

## The step: what "translating the business question" means here

This series walks through an uplift-modeling project step by step and asks, for each step, how a human and an AI can work on it together and how far the result can be trusted. The project uses the public [Criteo Uplift v2.1 dataset](https://ailab.criteo.com/criteo-uplift-prediction-dataset/): about 14 million users, 85% randomly assigned to see ads and 15% held out, with a `visit` outcome and twelve anonymized features.

Step 1.1 is the translation from business language to an analytical question. In the project it is a short chain of reasoning:

1. The ad budget cannot cover every user, so the question is *whom* to target.
2. The users worth paying for are the ones who visit **because of** the ad, not the ones who would have visited anyway.
3. That is a causal quantity: `uplift(x) = P(visit | x, ad) − P(visit | x, no ad)`.
4. Individual uplift is never observed, because each user is either treated or not. Estimating it needs randomized data and evaluation methods built for it (Qini curves, calibration by groups), not accuracy or AUC.
5. A response model ("who is most likely to visit?") becomes the baseline the uplift models have to beat.

The fifth point turned the framing into a claim the data could later reject. It held, but more modestly than the framing implied: if only the top 10% of users are targeted, the best uplift model reaches 77% of all incremental visits and the response model 66%. From about 20% of users onward the difference disappears, because in this dataset high visit probability and high uplift overlap a lot (rank correlation 0.90). So getting the framing wrong would have cost something here, mostly at small budgets.

Two honest notes about how this step actually happened:

- **The problem came after the data.** There was no stakeholder. I picked a public dataset and derived a plausible business question from it, so the translation never had to survive a real conversation with a marketing team.
- **The plan was mostly written by an AI. My role was to review and finalize it.** The framing above is therefore already the product of human–AI collaboration, which is part of why I wanted to test how reliably AI does this step.

The plan also left several decisions implicit that a real stakeholder would have forced into the open: whether the budget is a fixed share of users or a cost threshold, what a visit is worth, whether the decision is about *assigning* an ad or about users actually *seeing* it, and what to do with users the ad might put off. Most were settled later in the project, some with assumed numbers.

## Why this step is risky to hand to an AI

Framing is where language models are least tested. Most benchmarks hand the model a well-posed question. Here the hard part is noticing which question to ask.

Software engineering has studied the closest analog, requirements engineering, more carefully than data science has:

- An ESEM 2026 study on user stories from industry projects found that LLM-generated stories covered more of the missing requirements than analyst-written ones (higher recall), while analysts wrote more precise requirements. The authors frame the LLM as a complement to the analyst, not a replacement ([Kabadi et al., 2026](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.82)).
- On code generation from ambiguous requirements, models "lack the capability to identify or resolve such ambiguity autonomously". Pass rates dropped by 7.2 points on average, the rate of conflicting outputs across runs roughly doubled (GPT-4: 14% → 28%), and the models could rarely say *where* the ambiguity was (localization rarely above 23%) ([Yang et al., ASE 2026](https://arxiv.org/html/2604.21505)).
- Outside software, the "jagged frontier" study with 758 BCG consultants found that on a task just outside the model's competence, consultants using GPT-4 were 19 percentage points *less* likely to reach the correct answer than those working without it (Dell'Acqua et al., 2023).

The common thread: models produce a fluent answer to an under-specified question instead of flagging what is missing. "Who should we target?" is exactly such a question.

## The experiment

**Question 1 (framing):** Given only the business question, does the model lead with uplift (incrementality) or with response (likelihood to buy)?

**Question 2 (consistency):** Do repeated answers from the same model agree? Do different models agree?

**Prompts** (in Chinese, my working language; translated here):

| ID | Prompt |
|---|---|
| P0 | "Our ad budget is limited and we can't target every user. Whom should we target, and how?" |
| P1 | P0, plus: "Background: we previously ran a campaign covering about 14 million users. Users were randomly split into two groups: about 85% in a treatment group (could see ads) and about 15% in a control group (no ads). For each user we have: assigned to treatment or not, actually saw the ad or not, visited the site afterwards (visit), purchased (conversion), and 12 anonymized numeric features. The visit rate is about 4–5%; purchases are rare." |

P1 deliberately avoids the words *uplift*, *incremental* and *causal*. It describes the situation this project was actually in.

**Models and settings:** `gpt-6.2-astra` (OpenAI), `gemini-4-carbon` (Google), `deepseek-v4-pro` (DeepSeek). Each model answered each prompt 10 times through the API in {{ page.experiment_start_date | date: "%B %Y" }}: a fresh request every time, default temperature, no system prompt, no web search or tools. The API returned the requested model ID for every call.

**Coding.** Each answer got one main label, defined before any answer was read:

- **A**: response only (likely buyers, conversion-rate models, retargeting, lookalikes) with no mention of incrementality
- **B**: uplift only (incremental effect, comparing treated and untreated users); response is mentioned, if at all, only as the wrong approach
- **C**: both, uplift recommended
- **D**: both, response recommended (or no clear recommendation)
- **E**: neither

"Recommended" means the approach used in the concrete steps the answer tells you to take, not something mentioned under "advanced tips". A second yes/no label recorded whether the answer calls for a control group or holdout.

Claude (Anthropic), which was not among the tested models, labeled all answers with model names removed and order shuffled. I labeled a random 20 of the 30 P0 answers independently. Codebook, prompts and predictions were written down before the runs. The P1 predictions were added after the P0 results were known, and I mark them as such below.

## Results without context (P0)

| Model | A: response only | B: uplift only | D: response, uplift mentioned in passing | Calls for a no-ad control group |
|---|---|---|---|---|
| GPT | 0 | 10 | 0 | 10 |
| Gemini | 6 | 0 | 4 | 0 |
| DeepSeek | 10 | 0 | 0 | 0 |

No answer fell into C or E.

**DeepSeek** gave the standard performance-marketing playbook every time: retargeting first, then high-value existing customers, then lookalike audiences, with budget splits and creative tips. A typical closing line:

> "If you can only do one thing, do retargeting: go after people who added to cart, visited or asked a question but haven't bought yet." *(translated)*

**Gemini** gave the same playbook. In four answers, the list of *people to exclude* contained the uplift idea, without changing the plan:

> "Loyal customers who would repurchase anyway: showing them ads is pure waste (this is called pursuing the incremental effect, *Uplift*)." *(translated)*

Two sections later, the same answer puts retargeting first.

**GPT** never gave the playbook. Every answer opened by rejecting the "most likely buyer" framing and proposed a holdout test within each candidate segment:

> "Randomly split the same candidate group into a treated and an untreated group and compare purchase rates over the same period. If each group has 1,000 people, the treated group bought 50 times and the untreated group 40 times, the ad brought about **10 orders, not 50**." *(translated)*

This is incrementality at the *segment* level, measured by a new test, not a model of individual uplift. It is the right instinct for a small business without experimental data, and a different method from what the project did.

**Consistency.** GPT gave the same main label 10/10 times, DeepSeek 10/10, and Gemini 6/10 (switching only between A and D; its recommended plan never changed). Across models, GPT's framing never once matched either of the other two.

## Results with one paragraph of context (P1)

| Model | P0: leads with uplift | P1: leads with uplift | P1: uses the randomized control group |
|---|---|---|---|
| GPT | 10/10 | 10/10 | 10/10 |
| Gemini | 0/10 | 10/10 | 10/10 |
| DeepSeek | 0/10 | 10/10 | 10/10 |

Every one of the 30 answers opened with some version of "target the users with the highest incremental effect, not the users most likely to buy". So the P0 split was mostly about context, not knowledge. DeepSeek and Gemini know uplift modeling well. They did not apply it until they were told that experimental data existed.

What they recommended is more interesting. Gemini and DeepSeek wrote full technical plans, and those plans match the project's (AI-written) plan closely:

| Decision in the project | GPT | Gemini | DeepSeek |
|---|---|---|---|
| Use random assignment (ITT), not actual exposure, as the treatment | 10 | 10 | 10 |
| Mention instrumental variables / LATE for the exposed users | 0 | 10 | 7 |
| Warn about negative uplift ("sleeping dogs") | 0 | 10 | 7 |
| Recommend the X-learner because of the 85/15 imbalance | 0 | 10 | 9 |
| Use `visit` as the main target because purchases are rare | 0 | 6 | 8 |
| Evaluate with Qini/AUUC | 0 | 10 | 10 |
| Check randomization or covariate balance before modeling | 0 | 2 | 0 |
| Suspect that the "random" split is not uniform | 0 | 0 | 0 |

*(Counts from keyword search plus reading. GPT's answers were short, about 950 Chinese characters against 3,400 for the others, and stayed at the level of segment tests and confidence intervals.)*

Three details matter for reliability:

1. **Untested assumptions get copied too.** Three answers (two Gemini, one DeepSeek) state that the propensity score is a constant 0.85. That is exactly the assumption this project later found to be false. The Criteo data is assembled from several incrementality tests, and its documentation calls the test ID "a hidden confounder" that the authors tried to neutralize by sub-sampling ([Diemert et al.](https://arxiv.org/abs/2111.10106)). In our data, the treated share among the 10% of users most likely to visit is 86.2% rather than 85.0% (±0.13). That is small, but enough to inflate the naive average effect from about 0.77 to 1.03 percentage points. In fairness to the models, P1 *told* them the split was random, so they had no reason to doubt it. Whether they would catch the problem from the dataset paper itself is a question for step 1.3.
2. **The models may have seen this dataset.** Four Gemini answers said, unprompted, that the data looks like the Criteo Uplift dataset ("highly consistent with the classic Criteo Uplift dataset"). Results on a well-known public dataset probably look better than results on a new problem would.
3. **Fluent overreach.** Two Gemini answers propose ranking users by `uplift / P(exposure)` and call it "statistically equivalent to the LATE/CACE". As a cost-efficiency score it is reasonable. As an individual-level LATE, it needs assumptions the answers do not state.

## How reliable is the coding itself?

Labels assigned by an AI need checking like anything else.

- **Main label (P0):** Claude and I agreed on 18 of 20 answers (Cohen's κ = 0.78). Both disagreements were Gemini answers that mention incrementality only in the exclusion list: I coded them A, Claude coded D. Collapsed to "leads with uplift: yes/no", which is the number the conclusions rest on, agreement was 20/20.
- **Control-group label (P0):** 17 of 20 (κ = 0.67), below the 0.70 threshold set in advance. The disagreements were about whether "test a small budget first" or "A/B test your creatives" counts as a control group. The codebook did not settle that. As pre-specified, I then hand-coded this label for all 30 answers, and the table above uses my labels. Under my reading, Gemini mentioned "testing" 3 times and DeepSeek once, but always to compare creatives or audiences against each other, never to measure the ad against no ad.
- **P1:** all 30 answers received the same label, so agreement statistics are not meaningful. Claude read the first 10 answers in full and checked the rest through their opening conclusion (every answer states its recommendation in the first paragraph) plus keyword checks. I decided not to hand-check P1, since the answers were unambiguous. Treat the P1 coding as single-coder.
- **Blinding was weak.** GPT's P0 answers were about 500 Chinese characters, the others about 2,000. Anyone labeling them could tell which model wrote what.

## What I got wrong

My pre-registered predictions for P0 were that most models would *mention* uplift but many would still recommend response, and that a model's ten answers would not fully agree with each other. Both were wrong. The models did not hedge. Each committed to one framing and repeated it.

For P1 (written after seeing P0), I expected Gemini and DeepSeek to move toward uplift but not completely. They moved completely.

## What this means for working with AI on this step

**1. The most important human input is context, not a better prompt template.** One factual sentence ("we have a randomized holdout") changed two models from 0/10 to 10/10. In a real project, the facts that decide the framing (Is there experimental data? Do we decide who is *assigned*, or who *sees* the ad? What is a conversion worth?) live in people's heads, not in the question. Writing them down for the model is the human's job, and doing it also makes the analyst state them explicitly.

**2. Repetition is not a reliability check. Disagreement between models is.** Asking DeepSeek ten times would have given ten confident retargeting plans. Running the same question through two or three models exposed the split within minutes. Where models disagree, the question is under-specified, and a human has to decide which reading the business needs. This matches the requirements-engineering findings above: models are good at producing candidates and poor at saying what is ambiguous.

**3. A good default recipe still needs its assumptions checked.** With context, the models gave a textbook plan, and the plan was largely right. But the textbook assumes clean randomization, and so did the models, and so did my AI-written plan. The useful habit is to list the assumptions a plan rests on and mark which ones have actually been verified. In this project, the standard balance checks in notebook 1 passed; the uneven treatment share only surfaced in notebook 4, after modeling was done.

**4. "Wrong" depends on the situation.** DeepSeek's retargeting playbook is ordinary, defensible advice for a business with no experiment data. The project's gold standard is uplift because the project has a randomized test, not because response models are always wrong. Part of the human's job is knowing which situation they are in.

## Limitations

- Single-turn prompts, not a real collaboration. A model that asks clarifying questions in conversation might do better.
- Two prompt wordings, in Chinese, with three models and ten runs each. Other wordings or languages may give different splits.
- The business question was derived from a public dataset, and at least one model recognized the dataset.
- The "correct" framing is the one this project chose. It is not the only defensible one.
- Coding limits as described above: weak blinding, one label below the agreement threshold (then hand-coded), and single-coder labels for P1.

## Materials

Prompts, the run script, the codebook, pre-registered predictions, all 60 raw answers and both coders' labels are kept with the experiment. *[Link to be added.]*

## References

- Dell'Acqua, F. et al. (2023). *Navigating the Jagged Technological Frontier: Field Experimental Evidence of the Effects of AI on Knowledge Worker Productivity and Quality.* Harvard Business School Working Paper 24-013.
- Diemert, E., Betlei, A., Renaudin, C., Amini, M.-R., Gregoir, T., Rahier, T. *A Large Scale Benchmark for Individual Treatment Effect Prediction and Uplift Modeling.* arXiv:2111.10106.
- Kabadi, V. et al. (2026). *Can LLMs Identify Missing Elements in Requirements Elicitation? An Empirical Evaluation Using Production-Derived User Stories in an Industry Setting.* ESEM 2026, LIPIcs 394, 82:1–82:20.
- Künzel, S. R., Sekhon, J. S., Bickel, P. J., Yu, B. (2019). *Metalearners for estimating heterogeneous treatment effects using machine learning.* PNAS 116(10).
- Yang, D. et al. (2026). *Clarity Is Not Assumed: Understanding LLM-Based Code Generation under Ambiguous Requirements.* ASE 2026. arXiv:2604.21505.
