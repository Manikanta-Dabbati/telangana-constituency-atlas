# District boundaries

The atlas displays all 33 Telangana districts listed by the Government of Telangana. The layer uses Survey of India boundary data processed by Vivek Gupta. The dataset includes Hanumakonda and Warangal under their current names. [State district directory](https://www.telangana.gov.in/about/districts/)

## Geometry and label positions

The full-resolution district polygons come from commit `3e5e9b27001a03e17f00bf822b8cae0f28beeba8`. The import retained the published WGS84 longitude and latitude coordinates, multipart polygons and interior rings. The English display names follow Telangana usage. Telugu names are atlas labels. [Source GeoJSON](https://github.com/drguptavivek/soi-geojson/blob/3e5e9b27001a03e17f00bf822b8cae0f28beeba8/geojson/districts/36_TELANGANA.geojson)

Label anchors come from the companion browser dataset at the same commit. Import checks confirmed 33 unique district names, closed polygon rings, coordinates within Telangana's bounding region and an anchor inside each district. The layer contains 118,185 coordinate positions, including ring closures. [Label anchor source](https://github.com/drguptavivek/soi-geojson/blob/3e5e9b27001a03e17f00bf822b8cae0f28beeba8/web/public/data/districts/36_TELANGANA.geojson)

## Attribution and use

Credit the Survey of India for the boundary source and Vivek Gupta for processing. The Department of Science and Technology's 2021 geospatial guidelines, paragraph xiii, permit digital display and printing of Survey of India boundaries. The upstream project reports that the source archive did not specify separate redistribution terms. Its MIT license covers its own code and documentation only. The atlas uses this derivative for geographic reference. Check the official district notification for authoritative decisions near a boundary. [Geospatial guidelines](https://geospatial.dst.gov.in/Guidelines.aspx) · [Upstream source and licensing notes](https://github.com/drguptavivek/soi-geojson/blob/3e5e9b27001a03e17f00bf822b8cae0f28beeba8/README.md)
