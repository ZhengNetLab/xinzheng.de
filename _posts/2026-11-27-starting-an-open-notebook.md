---
title: "Starting an open notebook"
category: Notebook
meta: "Site introduction"
summary: "An open notebook on using AI in data science, checking its work, and deciding what the evidence supports."
---

An AI tool can turn a spreadsheet into a regression, a chart, and an explanation in minutes. The harder questions are familiar to any data scientist. Does the dataset capture what we care about? Do the assumptions hold? Does the result support the decision we want to make?

This notebook follows those questions through practical projects. I’m interested in where AI helps, from framing a question and exploring data to writing code and explaining results. I also want to see which checks catch errors that a polished answer can hide.

## What I plan to document

I’ll work through examples with public data where possible. Each case study will start with the question and explain the assumptions, the workflow, and the checks behind the conclusion. Where I use AI, I’ll show what it contributed and how I checked its output.

## Where causal inference fits

My uplift modeling project illustrates the kind of question I want to explore. A model can rank people by how likely they are to visit a website after seeing an ad. If the aim is to generate extra visits, the decision depends on whose behavior the ad is likely to change. The workflow begins by deciding which of those quantities the analysis needs to estimate.
