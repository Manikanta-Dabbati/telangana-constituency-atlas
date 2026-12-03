# Rivers, reservoir and neighboring states

The context layer uses Natural Earth public-domain vectors. The river and reservoir geometry comes from the 1:10 million collection. Neighboring state lines come from the 1:50 million collection. The atlas clips lines to 75.5–83.5° E and 14.4–21.5° N and rounds coordinates to five decimal places. All coordinates use geographic longitude and latitude (WGS84).

| Feature | Natural Earth source | Source Git blob |
| --- | --- | --- |
| Rivers and lake centerlines | [1:10m rivers and lake centerlines](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_rivers_lake_centerlines.geojson) | `61a0d7137a6ff1113cc259525e7479c63d5fec86` |
| Nagarjuna Sagar Reservoir | [1:10m lakes](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_lakes.geojson) | `e48ec603e0943b62f8c81960fb990bb6bab4a4a8` |
| Neighboring state borders | [1:50m Admin 1 lines](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_1_states_provinces_lines.geojson) | `41da0731acea59ed0ffc499e517e185a0d033a14` |

At these source scales, river courses and administrative lines are generalized for regional orientation. Use the atlas district and constituency layers for place lookup. Natural Earth may represent a river as multiple lengths, including lake centerlines in reservoirs.

[Natural Earth terms of use](https://www.naturalearthdata.com/about/terms-of-use/)
