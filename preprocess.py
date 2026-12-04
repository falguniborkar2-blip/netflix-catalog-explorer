"""
Netflix Catalog Explorer - data preprocessing (PV251 project)

Input : netflix_titles.csv  (Kaggle, shivamb/netflix-shows, 8,807 rows x 12 cols)
Output: data/data.js        (compact JSON wrapped in a JS variable, so the app
                              also works when index.html is opened from disk)

Steps
 1. Split multi-value cells (country, listed_in) into lists.
 2. Map the 42 Netflix categories onto 14 unified genres, so Movies and TV Shows
    can be compared (e.g. "Dramas" and "TV Dramas" -> "Drama").
 3. Separate the duration units: minutes for movies, seasons for TV shows.
 4. Parse date_added into a real date (year, month, fractional year).
 5. Derive lag = years between original release and addition to Netflix.
 6. Fix the 3 rows where the duration was typed into the rating column.

Run:  python preprocess.py
"""
import json
import pandas as pd

SRC = "netflix_titles.csv"
OUT = "data/data.js"

# --- 2. unified genres --------------------------------------------------------
GENRE_MAP = {
    "Dramas": "Drama", "TV Dramas": "Drama",
    "Comedies": "Comedy", "TV Comedies": "Comedy",
    "Stand-Up Comedy": "Stand-Up & Talk", "Stand-Up Comedy & Talk Shows": "Stand-Up & Talk",
    "International Movies": "International", "International TV Shows": "International",
    "British TV Shows": "International", "Spanish-Language TV Shows": "International",
    "Korean TV Shows": "International",
    "Documentaries": "Documentary", "Docuseries": "Documentary",
    "Science & Nature TV": "Documentary",
    "Action & Adventure": "Action & Adventure", "TV Action & Adventure": "Action & Adventure",
    "Children & Family Movies": "Kids & Family", "Kids' TV": "Kids & Family",
    "Romantic Movies": "Romance", "Romantic TV Shows": "Romance",
    "Thrillers": "Thriller & Mystery", "TV Thrillers": "Thriller & Mystery",
    "TV Mysteries": "Thriller & Mystery",
    "Horror Movies": "Horror", "TV Horror": "Horror",
    "Crime TV Shows": "Crime",
    "Sci-Fi & Fantasy": "Sci-Fi & Fantasy", "TV Sci-Fi & Fantasy": "Sci-Fi & Fantasy",
    "Anime Features": "Anime", "Anime Series": "Anime",
    "Independent Movies": "Independent",
    "Music & Musicals": "Music",
    "Reality TV": "Reality",
}
# everything else (Sports, Classic, Cult, LGBTQ, Faith, Teen, "Movies", "TV Shows") -> Other

# historic / special names -> current country used for the map position
COUNTRY_FIX = {"West Germany": "Germany", "East Germany": "Germany", "Soviet Union": "Russia"}

RATINGS = ["TV-Y", "TV-Y7", "TV-Y7-FV", "G", "TV-G", "PG", "TV-PG", "PG-13",
           "TV-14", "R", "TV-MA", "NC-17", "NR", "UR"]


def split(cell):
    if pd.isna(cell):
        return []
    return [p.strip() for p in str(cell).split(",") if p.strip()]


def main():
    df = pd.read_csv(SRC)
    print("raw shape", df.shape)

    # 6. duration typed into rating (Louis C.K. specials)
    bad = df["rating"].astype(str).str.contains("min", na=False)
    df.loc[bad, "duration"] = df.loc[bad, "rating"]
    df.loc[bad, "rating"] = pd.NA
    df["rating"] = df["rating"].fillna("NR").replace({"UR": "NR"})

    # 4. dates
    df["added"] = pd.to_datetime(df["date_added"].astype(str).str.strip(),
                                 format="%B %d, %Y", errors="coerce")
    print("unparsed dates:", df["added"].isna().sum())

    # 3. duration units
    num = df["duration"].astype(str).str.extract(r"(\d+)")[0].astype(float)
    df["minutes"] = num.where(df["type"] == "Movie")
    df["seasons"] = num.where(df["type"] == "TV Show")

    # 1. multi-values
    df["countries"] = df["country"].apply(split).apply(
        lambda l: list(dict.fromkeys(COUNTRY_FIX.get(c, c) for c in l)))
    df["genres"] = df["listed_in"].apply(split).apply(
        lambda l: list(dict.fromkeys(GENRE_MAP.get(g, "Other") for g in l)))

    countries = sorted({c for l in df["countries"] for c in l})
    genre_order = (pd.Series([g for l in df["genres"] for g in l])
                   .value_counts().index.tolist())
    genre_order = [g for g in genre_order if g != "Other"] + ["Other"]
    cidx = {c: i for i, c in enumerate(countries)}
    gidx = {g: i for i, g in enumerate(genre_order)}
    ridx = {r: i for i, r in enumerate(RATINGS)}

    rows = []
    for r in df.itertuples():
        if pd.isna(r.added):
            continue  # 10 titles without date_added cannot be placed in time
        t = r.added
        frac = t.year + (t.dayofyear - 1) / 366
        rows.append([
            r.title,
            0 if r.type == "Movie" else 1,
            [cidx[c] for c in r.countries],
            [gidx[g] for g in r.genres],
            round(frac, 3),                       # date added (fractional year)
            int(r.release_year),
            ridx.get(r.rating, ridx["NR"]),
            None if pd.isna(r.minutes) else int(r.minutes),
            None if pd.isna(r.seasons) else int(r.seasons),
            "" if pd.isna(r.director) else r.director,
            "" if pd.isna(r.description) else r.description,
            ", ".join(split(r.listed_in)),
        ])

    out = {
        "fields": ["title", "type", "countries", "genres", "added", "release",
                   "rating", "minutes", "seasons", "director", "description", "categories"],
        "countries": countries,
        "genres": genre_order,
        "ratings": RATINGS,
        "source": "Kaggle - Netflix Movies and TV Shows (shivamb), catalog until Sept 2021",
        "rows": rows,
    }
    import os
    os.makedirs("data", exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("window.NETFLIX = ")
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    print("titles exported:", len(rows), "| countries:", len(countries),
          "| genres:", genre_order)


if __name__ == "__main__":
    main()
