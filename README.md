![Telangana Atlas · One map, two languages](docs/portfolio/banner.png)

# Telangana Atlas

Explore Telangana maps in English and Telugu with clearly labeled hypothetical scenarios.

[View demonstration](https://manikanta-dabbati.github.io/telangana-constituency-atlas/) · [Engineering notes](docs/portfolio/CASE-STUDY.md) · [Implementation](build-scenario.py)

![Telangana Atlas application screen](docs/portfolio/result.png)

*Local static atlas with reference boundaries.*

## Engineering decision

Make projections explicit. The map separates reference boundaries from exploratory scenarios. The builder estimates population balance from a historical baseline. A static release makes results easy to inspect. Its projections do not establish an official proposal.

## Run and verify

Run python -m http.server 8080 --directory dist and open localhost:8080. Run node scripts/check-data.cjs to validate the packaged map. Rebuilding source layers has separate data requirements.

## Current limits

The 179-seat and 26-seat scenarios are hypothetical. Census and boundary limitations in the original sources remain applicable.

## Further reading

[Detailed setup and original documentation](docs/REFERENCE.md) · [Change history](https://github.com/Manikanta-Dabbati/telangana-constituency-atlas/commits/main)

Paths in the original documentation are relative to the repository root.
