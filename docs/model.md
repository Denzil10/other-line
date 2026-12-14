# Store model and fairness (2026-12-14)

Constants in `sim.js`: 20 s per shopper, 2.8 s per item (staffed), cash +12 s, coupons +25 s; self-checkout 22 s + 4.5 s/item, 4 machines; price check +45 s, declined card +35 s, attendant +30 s; trainee ×1.7, veteran ×0.7, chatty +14 s per shopper.

Fair-store check (`node tests/strategies.js sim.js`, 4,000 stores per trip, 2026-12-14): share of trips where the rule picks a line within 5 s of the best.

| Trip | Fewest shoppers | Fewest items | Visible estimate |
|---|---|---|---|
| A normal Tuesday | 37% | 51% | 97% |
| Who is on the till? | 34% | 42% | 97% |
| Express lane open | 41% | 44% | 96% |
| Self-checkout is open | 10% | 33% | 97% |
| Saturday rush | 16% | 25% | 96% |

Without the reroll the naive rules won 72-76% of the easy trips, which made the game trivial. The 3-4% the estimate misses are hidden events: luck, shown as "your read was right".
