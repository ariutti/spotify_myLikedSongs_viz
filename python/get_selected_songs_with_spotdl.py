#!/usr/bin/env python3

# use spotdl to download all the tracks given a "selected song" json
# This sketch has been tought to be used after a selection made by
# using the web loved song selection toolkit

#https://open.spotify.com/track/4TrCvd1PrqI14lZb7tEtYo


import json, subprocess, time
import argparse, sys

def main():
	ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
	ap.add_argument("json_in", help="file JSON di input")
	ap.add_argument("output_folder", help="output directory where to save audiofiles")
	args = ap.parse_args()

	try:
		print( args.json_in )
		fp = open(args.json_in, "r", encoding="utf-8")
	except:
		print("failed to open the Json file")
		exit()

	j = json.load(fp)

	NUM_TRACK = len(j)
	print( "We have {} tracks inside the list".format(NUM_TRACK) )

	for track in j:
		print( track["id"] )
		URL = f'https://open.spotify.com/track/{track["id"]}'
		# now use spotdl to download the track
		subprocess.run(["spotdl", URL,
			"--preload",
			"--print-errors",
			#"--scan-for-songs",
			"--overwrite", "skip",
			"--output", f"{args.output_folder}"
		])

if __name__ == "__main__":
    sys.exit(main())
