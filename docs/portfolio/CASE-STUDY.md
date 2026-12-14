# Telangana Atlas engineering notes

## The problem

Explore Telangana maps in English and Telugu with clearly labeled hypothetical scenarios.

## Make projections explicit

The map separates reference boundaries from exploratory scenarios. The builder estimates population balance from a historical baseline. A static release makes results easy to inspect. Its projections do not establish an official proposal.

## Implementation

[build-scenario.py](../../build-scenario.py)

```mermaid
flowchart LR
  Sources --> Python --> MapData --> SVG
  Parameters --> Python
```

## Verification

Run python -m http.server 8080 --directory dist and open localhost:8080. Run node scripts/check-data.cjs to validate the packaged map. Rebuilding source layers has separate data requirements.

## Limits

The 179-seat and 26-seat scenarios are hypothetical. Census and boundary limitations in the original sources remain applicable.

## Attribution and scope

The repository records the implementation and history. These notes explain the code. Individual feature ownership and independent interview performance have not been assessed. Frameworks, models and datasets retain their own terms. See existing notices. Documentation and configuration improvements were prepared with OpenAI Codex.
