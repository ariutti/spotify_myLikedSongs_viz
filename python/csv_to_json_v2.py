#!/usr/bin/env python3
"""
Converte l'export CSV dei brani preferiti di Spotify nel formato JSON
usato dalla tua web app (stesso schema di 04_mySavedPlaylist.json).

Opzionalmente recupera l'URL di preview (30 secondi) da Deezer, cercando
ogni traccia tramite ISRC.

Uso:
    python csv_to_json.py Liked_Songs.csv mySavedPlaylist.json
    python csv_to_json.py Liked_Songs.csv out.json --fetch-previews
    python csv_to_json.py Liked_Songs.csv out.json --fetch-previews --cache deezer_cache.json
    python csv_to_json.py Liked_Songs.csv out.json --no-album-slug
"""
import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

DEEZER_ISRC_URL = "https://api.deezer.com/track/isrc:{isrc}"
REQUEST_DELAY = 0.12   # Deezer: ~50 richieste ogni 5 secondi
SAVE_EVERY = 50        # salva la cache ogni N richieste


# ---------------------------------------------------------------- utilità
def to_float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def to_int(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def split_list(v, sep):
    return [x.strip() for x in (v or "").split(sep) if x.strip()]


def slugify_album(name):
    """'Nite Versions' -> 'nite_versions' (minuscolo, spazi -> underscore)."""
    s = name.strip().lower()
    s = re.sub(r"\s+", "_", s)
    s = re.sub(r"[:,!?\"'’.]", "", s)  # rimuove punteggiatura "rumorosa"
    return s


# ---------------------------------------------------------------- Deezer
def load_cache(path):
    if path and os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_cache(path, cache):
    if not path:
        return
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=0)
    os.replace(tmp, path)


def deezer_preview(isrc, retries=4):
    """
    Restituisce (stato, url):
      ("ok", url)       preview trovata
      ("notfound", None) traccia non presente su Deezer / senza preview
      ("error", None)   errore temporaneo (non va messo in cache)
    """
    url = DEEZER_ISRC_URL.format(isrc=isrc)
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "csv-to-json/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.load(resp)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return "notfound", None
            time.sleep(1.5 * (attempt + 1))
            continue
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            time.sleep(1.5 * (attempt + 1))
            continue

        err = data.get("error")
        if err:
            # code 4 = quota superata -> aspetta e riprova
            if err.get("code") == 4:
                time.sleep(5)
                continue
            # code 800 = no data (ISRC sconosciuto)
            if err.get("code") == 800 or err.get("type") == "DataException":
                return "notfound", None
            time.sleep(1.5 * (attempt + 1))
            continue

        preview = data.get("preview") or None
        return ("ok", preview) if preview else ("notfound", None)
    return "error", None


def fetch_previews(isrcs, cache_path):
    """Riempie e restituisce una cache {isrc: url|None} per gli ISRC dati."""
    cache = load_cache(cache_path)
    todo = [i for i in dict.fromkeys(isrcs) if i and i not in cache]
    print(f"Deezer: {len(todo)} ISRC da cercare "
          f"({len(cache)} già in cache)...", file=sys.stderr)

    done = 0
    try:
        for isrc in todo:
            status, url = deezer_preview(isrc)
            if status != "error":
                cache[isrc] = url
            done += 1
            if done % SAVE_EVERY == 0:
                save_cache(cache_path, cache)
                print(f"  {done}/{len(todo)}", file=sys.stderr)
            time.sleep(REQUEST_DELAY)
    except KeyboardInterrupt:
        print("\nInterrotto: salvo la cache e proseguo con i dati disponibili.",
              file=sys.stderr)
    finally:
        save_cache(cache_path, cache)
    return cache


# ---------------------------------------------------------------- conversione
def convert_row(row, album_slug=True, preview_cache=None):
    uri = row["Track URI"].strip()
    track_id = uri.split(":")[-1]
    album = row["Album Name"]
    release = (row.get("Release Date") or "").strip()
    isrc = (row.get("ISRC") or "").strip()

    return {
        "danceability": to_float(row["Danceability"]),
        "energy": to_float(row["Energy"]),
        "key": to_int(row["Key"]),
        "loudness": to_float(row["Loudness"]),
        "mode": to_int(row["Mode"]),
        "speechiness": to_float(row["Speechiness"]),
        "acousticness": to_float(row["Acousticness"]),
        "instrumentalness": to_float(row["Instrumentalness"]),
        "liveness": to_float(row["Liveness"]),
        "valence": to_float(row["Valence"]),
        "tempo": to_float(row["Tempo"]),
        "id": track_id,
        "uri": uri,
        "analysis_url": f"https://api.spotify.com/v1/audio-analysis/{track_id}",
        "duration_ms": to_int(row["Duration (ms)"]),
        "time_signature": to_int(row["Time Signature"]),
        "name": row["Track Name"],
        "artist": split_list(row["Artist Name(s)"], ";"),
        "album": slugify_album(album) if album_slug else album,
        "genres": split_list(row["Genres"], ","),
        "release_year": release[:4] if release else "",
        # Campo extra rispetto al formato originale: serve alla web app per
        # ricavare l'anteprima al volo (es. da Deezer). Può essere ignorato.
        "isrc": isrc,
        "preview_url": (preview_cache or {}).get(isrc),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv_in", help="file CSV di input")
    ap.add_argument("json_out", help="file JSON di output")
    ap.add_argument("--no-album-slug", action="store_true",
                    help="mantiene il nome album originale invece dello slug")
    ap.add_argument("--fetch-previews", action="store_true",
                    help="recupera l'URL di preview da Deezer (via ISRC)")
    ap.add_argument("--cache", default="deezer_cache.json",
                    help="file di cache per Deezer (default: deezer_cache.json)")
    args = ap.parse_args()

    # utf-8-sig gestisce il BOM all'inizio del CSV
    with open(args.csv_in, newline="", encoding="utf-8-sig") as f:
        rows = [r for r in csv.DictReader(f) if r.get("Track URI", "").strip()]

    preview_cache = None
    if args.fetch_previews:
        isrcs = [(r.get("ISRC") or "").strip() for r in rows]
        preview_cache = fetch_previews(isrcs, args.cache)

    tracks = [convert_row(r, album_slug=not args.no_album_slug,
                          preview_cache=preview_cache) for r in rows]

    with open(args.json_out, "w", encoding="utf-8") as f:
        json.dump(tracks, f, ensure_ascii=False, indent=2)

    msg = f"Convertite {len(tracks)} tracce in {args.json_out}"
    if args.fetch_previews:
        found = sum(1 for t in tracks if t["preview_url"])
        msg += f" | preview trovate: {found}/{len(tracks)}"
    print(msg)


if __name__ == "__main__":
    sys.exit(main())
