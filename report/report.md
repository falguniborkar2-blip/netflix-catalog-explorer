# Netflix Catalog Explorer: How the Global Netflix Catalog Was Built

## Authors

 - Varsha Thakur (587068)
 - Falguni Borkar (580903)

## Used technologies

1. Python
    - Pandas (data cleaning and preprocessing)
2. JavaScript
    - D3.js v7 (all charts, the map, brushing, transitions)
    - HTML5 Canvas (the scatter plot with ~8,800 dots)
3. HTML + CSS (static web app, no server needed)
4. world-atlas / Natural Earth 1:110m (land outline for the map)

## Keywords

 - movies
 - TV shows
 - streaming
 - entertainment
 - geography
 - trend
 - linked views

## Abstract 

Netflix Catalog Explorer is an interactive dashboard about how the global Netflix catalog was put together between 2008 and September 2021. It is built on the Kaggle Netflix dataset of 8,807 movies and TV shows and answers six questions: whether the balance between movies and TV shows changed over time, which countries contribute the most titles, whether movies and TV shows favour different genres, how movie length differs between genres, how long titles wait between their original release and their arrival on Netflix, and how the genre mix shifted from year to year.

The page shows six linked views: a 100% stacked area chart, a world bubble map with a top-countries list and a genre-mix panel, a genre "lean" chart, violin plots, a genre stacked area chart and a scatter plot. All views share one filter state. Filtering by type, country, genre, rating, movie length or year, or clicking any country, genre or time range, updates every view at once. A play button animates the timeline so you can watch the catalog grow year by year, and a title search opens a detail card for any movie or show.

## Data sources + data preprocessing

Data source:
- [Kaggle: Netflix Movies and TV Shows (shivamb)](https://www.kaggle.com/datasets/shivamb/netflix-shows): 8,807 titles × 12 attributes (type, title, director, cast, country, date added, release year, rating, duration, categories, description). The catalog runs to September 2021, so 2021 is a partial year.
- [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth 1:110m) for the land outline of the map. Country positions on the map are approximate centroids that we added by hand.

Preprocessing (Python, `preprocess.py`):

- **Multi-value cells:** `country` and `listed_in` hold several values separated by commas. We split them into lists, so a co-production counts once for each of its countries.
- **Unified genres:** Netflix uses different category names for movies and TV shows ("Dramas" vs "TV Dramas", "Children & Family Movies" vs "Kids' TV"). To compare the two types (task T3), we mapped the 42 Netflix categories onto 16 shared genres plus "Other". International, British, Spanish-language and Korean TV categories were merged into "International".
- **Duration:** this column uses minutes for movies and seasons for TV shows, so we split it into two numeric columns.
- **Dates:** we parsed `date_added` ("September 25, 2021") into a real date and a fractional year. The 10 titles without a date were dropped, which leaves 8,797 titles.
- **Derived attribute:** *wait* = year added − release year (task T5). The few negative values were set to 0.
- **Data errors:** in 3 stand-up specials the duration had been typed into the `rating` column. We moved it back and marked the rating as "NR".
- **Historic countries:** West/East Germany were mapped to Germany and the Soviet Union to Russia, so they can be placed on a modern map.
- **Early years:** only 30 titles were added between 2008 and 2013, which is too few for stable percentages. On the timeline they are grouped into the first bucket, shown as "≤2014".
- **Export:** a compact JSON file (`data/data.js`), loaded as a script so the app also works when `index.html` is opened directly from disk.

`director` (29.9% missing) is shown only in the detail card, so its gaps affect none of the six tasks. Titles with an unknown country (9.4%) are left out of the map but included in every other view.

## Motivation

We both watch a lot of Netflix and often wondered why the catalog feels so different from one year (or one country) to the next. The dataset lets us test a few common beliefs: that Netflix is turning into a "TV show platform", that it depends mainly on Hollywood, and that its catalog has become more international. We wanted a tool where you can freely ask follow-up questions, such as "what does India add, and how long are those movies?" or "do TV shows reach Netflix faster than movies?", without making a new chart for every question.

## Explanation of the design choices

**Layout.** Six views sit in one dashboard grid, one per task, each marked with a letter (A–F) and its task tag (T1–T6). The filter bar stays fixed at the top while scrolling. Active filters appear as removable chips under it, and four summary figures (titles, % movies, countries, median wait) give the headline numbers for the current selection.

**One colour = one meaning.** Pink always means movies and orange always means TV shows, in every view. The six most common genres keep one fixed colour everywhere (blue = International, yellow = Drama, teal = Comedy, coral = Documentary, violet = Kids & Family, green = Action & Adventure). All other genres are grey, so colours never change meaning when a filter changes. We checked the genre palette for colour-vision deficiencies on the dark background. Because some pairs are close for deuteranopia, every coloured area also has a direct text label or a legend.

- **A · 100% stacked area (T1).** This shows the *share* of movies vs TV shows rather than raw counts, because the count grows so much that it hides changes in the proportions. A Share/Count toggle shows the volume when needed. Dragging across the chart (brushing) filters the whole dashboard to those years.
- **B · Bubble map + top-countries bars + genre mix (T2).** The map gives the geographic overview. Bubble area is proportional to the number of titles. The map alone makes smaller countries hard to compare (a limitation we noted in the final design), so we added a ranked bar list next to it for exact comparison. Hovering a country, on the map or in the list, shows its genre mix. Clicking it filters the dashboard.
- **C · Genre lean bars (T3).** There are about 2.3× more movies than TV shows, so raw counts would always favour movies. For each genre we compute the % of movies and the % of TV shows that carry the genre, then show the two as a 100% bar with a dashed 50/50 line. A bar crossing the line shows which type the genre "leans" to, and the exact percentages are printed next to it.
- **D · Violin plots (T4).** Box plots hide the shape of a distribution. Violins show where movie lengths really cluster. A white dot marks the median and a white bar the middle 50%. When the movie-length filter is set, its range is shaded on the axis.
- **E · 100% stacked area of genres (T6).** This shows how the genre mix shifts each year. The six featured genres are kept and the rest are grouped as "Others", so the chart stays readable. If the user filters by a non-featured genre (e.g. Horror), it gets its own light band, so the selection is always visible.
- **F · Scatter + median lines (T5).** One dot per title: date added vs years since release. Most waits are between 0 and 3 years, while a few classics wait more than 50, so we used a symlog scale that keeps the short waits readable without cutting off the long tail. Median lines per type and year summarise the trend. With about 8,800 points, the scatter is drawn on a canvas and hovering uses a quadtree to find the nearest dot. Clicking a dot opens a detail card.

**Interaction: one shared state.** Every filter control and every click writes into a single state object, and all views redraw from it. We used *cross-filtering*: each view ignores the filter on its own dimension. For example, after clicking "Romance" in view C, view C still shows every genre with Romance highlighted, while all other views only show romance titles. This way users see their selection next to the alternatives. Tooltips with exact values are on every mark, and Reset clears everything.

**Integrated timeline.** The play button sets the start to ≤2014 and moves the end year forward once per second. All views redraw, and the map bubbles grow with animated transitions, so you can watch the catalog being built. Time-based views (A, E, F) keep the full time axis and darken the years outside the selection instead of cutting them off.

**Changes compared to the Final Design Sheet:**
- In view F the x-axis is the *date added* instead of the release year. With release year on the x-axis, old titles always have long waits (a built-in diagonal), which does not answer T5. With date added, the trend over time can be read directly. We also added median lines.
- We added a ranked top-countries list next to the map, to address the "small countries are hard to compare" limitation.
- We added a title search with a detail card, summary figures, filter chips and a Share/Count toggle in view A.
- The violins are drawn vertically, sharing one minutes axis, so medians can be compared along a common scale.

## Interesting observations

- **Netflix did not turn into a TV-show platform.** The movie share dropped from about 80% (≤2014) to 59% in 2016, then went back to around 70% in 2017–2019, and was 66% in 2021. TV shows grew, but movies still make up about two thirds of what Netflix adds each year.
- **The catalog became much more international.** In 2015 the six biggest genres were roughly equal (12–14% each). From 2017 onward "International" became the largest genre at 21–25% of all genre tags.
- **The United States dominates, India is a clear second.** The US is involved in 3,684 titles and India in 1,046, ahead of the UK (805). India is very movie-heavy: 92% of its titles are movies, mostly International, Drama and Comedy.
- **Indian movies are long.** The median Indian movie runs about 127 minutes, compared with 94 for US titles. In view D, Drama and Action & Adventure have the highest median length (about 108–109 min), while Stand-Up (65 min), Documentaries (86) and Kids & Family (87) are the shortest.
- **Some genres exist almost only for one type.** Crime (18% of TV shows), Reality (10%) and Anime (7%) are TV genres, while Independent (12% of movies) and Music (6%) are almost only movies. Action & Adventure leans strongly to movies (14% vs 6%), Kids & Family to TV (17% vs 10%).
- **Every country has its own profile.** Japan is 62% TV and its second genre is Anime. South Korea leans to Romance.
- **TV shows arrive fast, movies arrive later and later.** In 2020–2021 more than 60% of the TV shows were added in their release year (median wait 0 years). The median wait for movies rose from 0 years (2015–2016) to 3 years (2021), because Netflix licensed more older films. Indian movies have a median wait of 3 years.

## Lessons learned

- **Preprocessing decides what you can show.** Without merging "Dramas" and "TV Dramas", task T3 could not be answered at all. Splitting multi-value cells also changes counts (a co-production counts for each country), and we had to state this clearly in the interface.
- **Shares and counts tell different stories.** The fast growth in raw numbers hides the fact that the movie/TV balance barely moved. Showing proportions, with counts on demand, was essential.
- **Linked views need a single source of truth.** Keeping one shared state and letting each view ignore its own dimension (cross-filtering) made the interactions predictable and the code much simpler than wiring views to each other.
- **Performance matters for scatter plots.** About 8,800 SVG circles made the animation slow. Drawing them on a canvas and using a quadtree for hover kept everything smooth.
- **Colour is a design resource with limits.** We had to reserve colours (pink/orange for types, six genre hues, grey for the rest) and check them for colour-vision deficiencies instead of giving every genre its own hue.

## Contributions of each teammate

*(Please edit this section so it matches who actually did what.)*

- **Varsha Thakur:** dataset selection and data/task description, design sheets (ideas and one alternative design), work on the final design, preprocessing checks, interesting observations and the report.
- **Falguni Borkar:** design sheets (ideas and one alternative design), the final design presentation, implementation of the dashboard (D3.js views, linked interaction, timeline animation), the video demonstration and the report.
- **Together:** choosing the six tasks, merging both alternative designs into the final Catalog Explorer design, and testing.

## Link to the project

Deployed version: [Netflix Catalog Explorer](https://falguniborkar2-blip.github.io/netflix-catalog-explorer/)

Source code: [github.com/falguniborkar2-blip/netflix-catalog-explorer](https://github.com/falguniborkar2-blip/netflix-catalog-explorer)

## Screenshots

Overview of the whole dashboard:

![Overview of all six linked views](images/overview.png)

Filtering by country (India) and genre (Romance): every view updates, and the clicked items stay highlighted in their own views:

![India and Romance selected](images/india_romance.png)

Timeline playback: the catalog grows year by year, and years outside the selection are darkened:

![Timeline animation in progress](images/play_timeline.png)

Brushing years in view A, filtering to movies, and opening a title's detail card through the search:

![Brushing, type filter and detail card](images/movies_brush_detail.png)

Tooltip on the movie-length violins:

![Violin tooltip](images/tooltip_violin.png)

---
