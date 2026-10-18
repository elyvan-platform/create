---
name: technical-review
description: "Use when reviewing code or a design during development, before final testing: modelling, duplication, coupling, premature abstraction and misplaced logic."
---

# Technical Review

Process guide. `AGENTS.md` keeps precedence.

## Goal

Catch structural problems before final tests, while they are cheap to fix.

## Look for

- poor data or domain modelling;
- duplication, and logic placed in the wrong layer or app;
- tight coupling and premature abstractions;
- errors swallowed into empty or neutral states;
- missing validation of external input;
- user-facing behaviour that is confusing or inconsistent.

## Output

A short list of findings, most important first, each with the file, the problem and a concrete
suggestion. Mark which findings block merging.

## Rule

Technical review does not replace tests; it happens before them.
