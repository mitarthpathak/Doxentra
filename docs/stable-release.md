# What a validated stable version needs

Version 1.0.0 is the first formal release, not a validated one.

| Requirement | Today |
| --- | --- |
| Accuracy is measured on at least 100 documents of varied layouts, with the owners' consent or fully invented, and published | 11 invented samples: 98.3% precision and 92.6% recall in the [live run](benchmark/benchmark-live-gemini.md) of 12 October 2026 |
| Values marked "high confidence" are right at least 98% of the time on that set | 97.9% of 94 values |
| Hindi documents are checked by fluent readers | 1 bilingual sample |
| Someone outside the team has reviewed access control and High-Privacy Mode | Not done |
| CI passes on the release commit | Passing |

To measure again, start the API and run `npm run benchmark`. [Releasing](releasing.md) explains the rest.
