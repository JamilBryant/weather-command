# 🌦️ Weather Command

**Real-time weather. Detailed observations. Aviation-focused monitoring.**

Weather Command is a mobile-friendly weather monitoring application designed to combine the simplicity of everyday weather apps with the detailed atmospheric observations used in professional weather and aviation operations.

The application brings weather forecasts, radar, airport observations and specialized cold-weather monitoring into one accessible interface.

## Features

### General Weather
- Current weather conditions
- Hourly weather forecasts
- Seven-day forecasts
- Temperature, humidity and dew point
- Wind speed, direction and gusts
- Severe weather alerts
- Saved locations
- Mobile-friendly interface

### Weather Radar
- NOAA NEXRAD radar access
- Regional precipitation monitoring
- Terminal Doppler Weather Radar resources
- Satellite imagery resources
- Weather forecast model resources

### Observation History
- Five-minute ASOS observations
- Hourly METAR observations
- Daily observation summaries
- Interactive line graphs
- Detailed observation tables
- Temperature and dew point trends
- Relative humidity
- Visibility and atmospheric pressure
- Raw METAR reports, where available

### ❄️ Deice Mode

Deice Mode is a specialized monitoring interface designed for users interested in aviation weather and winter operations.

Features include:

- Air temperature
- Dew point temperature
- Temperature and dew point spread
- Relative humidity
- Wind conditions
- Freezing-temperature indicators
- Observation timestamps and freshness
- METAR and TAF resources
- Historical atmospheric trends

Louisville Muhammad Ali International Airport (KSDF) is the default aviation monitoring station.

## Weather Data Sources

Weather Command uses publicly available meteorological data and resources from established weather organizations.

| Source | Purpose |
|---|---|
| National Weather Service (NWS) | Current conditions, forecasts and alerts |
| NOAA NEXRAD | Doppler radar |
| Iowa Environmental Mesonet (IEM) | Historical ASOS and METAR observations |
| Aviation Weather Center (AWC) | Aviation weather resources |
| Storm Prediction Center (SPC) | Severe weather outlooks |
| Kentucky Mesonet | Regional surface observations |
| Weather Prediction Center (WPC) | Precipitation and winter weather guidance |

Data availability and reporting frequency depend on the originating weather provider.

## Technology

- HTML5
- CSS3
- JavaScript
- REST APIs
- Cloudflare Pages
- Cloudflare Pages Functions
- Progressive Web App (PWA) architecture

## Deployment

Weather Command is designed to be hosted using Cloudflare Pages.

1. Clone or download this repository.
2. Connect the repository to Cloudflare Pages.
3. Select `main` as the production branch.
4. Set the framework preset to `None`.
5. Leave the build command blank.
6. Set the build output directory to `.`.
7. Deploy the application.

The backend functions are designed to retrieve weather data from external providers while reducing browser cross-origin connection issues.

## Development Roadmap

- [x] Responsive weather dashboard
- [x] Hourly and daily forecast interfaces
- [x] Dedicated Deice Mode
- [x] Observation history tables
- [x] Historical weather graphs
- [x] Weather API backend
- [x] Progressive Web App foundation
- [ ] End-to-end live data validation
- [ ] Enhanced interactive radar
- [ ] Embedded weather forecast models
- [ ] Background weather notifications
- [ ] Expanded international weather coverage
- [ ] Custom weather monitoring thresholds
- [ ] Historical data export
- [ ] Improved observation reliability and redundancy

## Project Status

**Version 3.1 — Active Development**

Weather Command is currently under development. Live data integrations, reporting intervals and browser compatibility are undergoing validation.

## Disclaimer

Weather Command is an independent weather monitoring application intended for informational purposes only.

It is not affiliated with NOAA, the National Weather Service, the FAA, UPS or any other aviation organization.

Weather Command is not a certified aviation weather system and must not replace approved aviation weather sources, operational procedures, aircraft inspections or official deicing guidance.

Weather observations may be delayed, incomplete or temporarily unavailable.

## Contributing

Suggestions, bug reports and feature requests are welcome through GitHub Issues.

---

**Weather Command**

*Weather intelligence without the clutter.*
