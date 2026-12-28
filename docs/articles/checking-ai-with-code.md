# Do not trust the model: checking AI-read documents in code

*Draft for publication.*

Ask a language model to read an invoice and it will return neat JSON, including when it misread a
digit. Its own confidence does not help much: in one of our benchmark runs, the few wrong values had a
*higher* average confidence (98.5%) than the right ones (91.0%). Only two values were wrong, so that is
an anecdote and not a law, but it matches why we built Doxentra to check the model instead of believing it.

## Some numbers check themselves

Many Indian document numbers carry their own proof:

- **Aadhaar** has 12 digits, never starts with 0 or 1, and ends in a Verhoeff check digit. Verhoeff
  catches every single wrong digit and every swap of two neighbouring digits.
- **GSTIN** has 15 characters: a state code, the holder's PAN, an entity number, usually a Z, and a
  check character over the first 14.
- **PAN** has no published checksum, so we do not claim to verify one. Its 4th letter gives the
  type of holder, and its 5th should match the holder's surname, or the name of a company.

Arithmetic works too. Items should add up to the subtotal, and marks to the total. None of this
needs AI. It is ordinary code with ordinary tests.

A failed check does not tell you which side is wrong. The model may have misread the number, or the
document itself may be wrong. So Doxentra flags it and shows the place on the page, and a person decides.

## A confidence score made of evidence

| Part | Weight | Question |
| --- | --- | --- |
| Model | 50% | How sure is the model? |
| Source | 30% | Is the quoted text really in the document, and does it contain the value? |
| Validation | 20% | Do the format and consistency checks pass? |

Then come limits. A value read from a scan cannot score above 0.90, because there is no independent text to
compare it with. If a document has text and neither the quote nor the value is in it, the score cannot
pass 0.40, however sure the model is.

## What we measured

On 11 invented sample documents, a live run got 98.3% of the values it returned right, and found 92.6% of
the values it should have. It found 8 of 9 planted problems. In one document the AI did not answer in time,
and simpler rules read it instead; most of the missing values come from there.

Eleven documents made by us are a smoke test, not proof. Measuring more, and more varied, ones is
[what we need before calling a version validated](../stable-release.md).

## Try it

The code is in `server/lib/idchecks.js`, `validate.js` and `confidence.js`. The whole app runs
without an API key; the [developer guide](../development.md) shows how.
