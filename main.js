window.SCRIPT_VERSIONS = window.SCRIPT_VERSIONS || {}; window.SCRIPT_VERSIONS["main.js"] = "20261221f";
// for debugging purposes
let NUM_PARTICLE_TO_BE_CONSIDERED = 300;
//let PARTICLE_SUBSET;

// DATASET *********************************************************************
// If not empty, this CSV (or JSON) file is loaded automatically when the page opens
// (it must be reachable through your local web server). Leave it empty ("")
// to always start from the "drop a file here" screen.
// In any case you can load another file with drag-and-drop or the file chooser
// (see datasetLoader.js).
let DEFAULT_DATASET_URL = "./myDatasets/Liked_Songs.csv";
let DATASET_READY = false; // true once a dataset has been loaded
let SETUP_DONE = false;


// don't touch here below ******************************************************
let particles = [];
//let sampleLoadedCounter = 0;
//let TMP_SONG_LOADED = false;
let LOAD_LOCAL_MP3 = false;
let NUM_VALID_PREVIEWS = 0;
let NUM_MISSING_DATA = 0; // tracks without audio analysis
let NUM_NO_PREVIEW = 0;   // tracks for which Deezer has no preview (found while hovering)
const MISSING_DATA_RADIUS = 5;
//let ALL_SONGS_LOADED = true;
let axis = [];

let COLOR_FROM;
let COLOR_TO;

let loadingBar;
let particleLookingForPlace;

let SAVED_SONGS_JSON = []
let SAVED_SONGS_OBJECTS = [] // a place where we collect SavedSongs instances
// a ref to a specific DOM element where to list all the saver tracks
let SAVED_SONGS_TABLE
let SAVE_SELECTION_BUTTON

let INFO_BOX
let filterBox

// PHYSICS STUFF ***************************************************************
let EVERYTHING_ON_ITS_RIGHT_PLACE = false;

let grid;

class SpatialGrid {
  constructor(w, h, cellSize, maxItems) {
    this.cell = cellSize;
    this.cols = Math.max(1, Math.ceil(w / cellSize));
    this.rows = Math.max(1, Math.ceil(h / cellSize));
    this.head = new Int32Array(this.cols * this.rows);
    this.next = new Int32Array(maxItems);
  }

  clear() { this.head.fill(-1); }

  // gli indici sono "clampati": una particella finita fuori dal canvas
  // finisce nella cella di bordo e non viene mai persa
  cellX(x) { return Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cell))); }
  cellY(y) { return Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.cell))); }

  insert(i, x, y) {
    const c = this.cellY(y) * this.cols + this.cellX(x);
    this.next[i] = this.head[c];
    this.head[c] = i;
  }
}



// SETUP ///////////////////////////////////////////////////////////////////////
// Everything which does not depend on the dataset is done here, once.
// The dataset itself is handled by loadDataset().
function setup() {
  print( "setup")
  // Found a way to place the cnavas in a specific position inside the HTML
  // ref: https://stackoverflow.com/questions/67423267/how-to-use-div-appendchildcanvas-in-p5js
  const canvas = createCanvas(1200, 800);
  canvas.parent("canvas_goes_here");
  canvas.style("display", "block");

  //smooth()

  // some graphics stuff
  COLOR_FROM = color(81, 127, 255);
  COLOR_TO = color(255, 114, 48);

  // we have to take care of the AudioContext an make it work only if necessary
  getAudioContext().suspend();

  // font stuff
  textSize(24);
  textAlign(CENTER, CENTER);

  // INFO BOX stuff
  INFO_BOX = document.getElementById("song_info_box");
  INFO_BOX.setAttribute("style", "display:none");

  SAVED_SONGS_TABLE = document.getElementById("saved_songs_table");
  SAVE_SELECTION_BUTTON = document.getElementById("save_selection_button");
  SAVE_SELECTION_BUTTON.addEventListener("click", save_my_track_selection );
  SAVE_SELECTION_BUTTON.disabled = true;

  SETUP_DONE = true;

  // a file may have been chosen / dropped while p5 was still starting up
  flushPendingDataset();

  // try to load the default dataset (if any). If it is not there, or if the
  // user has already loaded a file in the meantime, nothing happens.
  if( DEFAULT_DATASET_URL ) {
    fetch( DEFAULT_DATASET_URL )
      .then( response => response.ok ? response.text() : Promise.reject() )
      .then( text => {
        if( !DATASET_READY ) {
          loadDatasetFromText( text, DEFAULT_DATASET_URL.split("/").pop() );
        }
      })
      .catch( () => print("no default dataset found: waiting for a CSV file") );
  }

} // end of SETUP


// DATASET /////////////////////////////////////////////////////////////////////
// (Re)builds the whole visualization from a list of songs. It can be called
// as many times as needed: whatever belongs to the previous dataset is
// discarded first.
function loadDataset( songList ) {

  // 1. clean up everything related to the previous dataset
  stopAllPlayback();
  clearSavedSelection();
  resetFilterControls();
  INFO_BOX.setAttribute("style", "display:none");

  DATASET_READY = false;
  particles = [];
  axis = [];
  NUM_VALID_PREVIEWS = 0;
  NUM_MISSING_DATA = 0;
  NUM_NO_PREVIEW = 0;
  EVERYTHING_ON_ITS_RIGHT_PLACE = false;

  print( "There are ", songList.length, " songs inside the database");

  // 2. we need to find the min and max value of every feature we use
  let min_x =  Infinity;
  let max_x = -Infinity;
  let min_y =  Infinity;
  let max_y = -Infinity;
  // maybe later we should use also come other scale
  // with its min an max values. Like for the color, and the radius
  let min_w =  Infinity;
  let max_w = -Infinity;
  let min_z =  Infinity;
  let max_z = -Infinity;

  let validCount = 0;
  for(let i=0; i<songList.length;i++) {
    // tracks without audio analysis must not stretch the axes
    if( isMissingAudioFeatures( songList[i] ) ) continue;
    validCount++;
    let tempo = songList[i]["tempo"];
    let danceability = songList[i]["danceability"];
    let energy = songList[i]["energy"];
    let valence = songList[i]["valence"];

    // using BPM as x-axis
    if( tempo > max_x ) max_x = tempo;
    if( tempo < min_x ) min_x = tempo;
    // using danceability as y-axis
    if( danceability > max_y ) max_y = danceability;
    if( danceability < min_y ) min_y = danceability;
    // using energy as a dimension scale
    if( energy > max_w ) max_w = energy;
    if( energy < min_w ) min_w = energy;
    // using valence as color scale
    if( valence > max_z ) max_z = valence;
    if( valence < min_z ) min_z = valence;
  }

  if( validCount < 2 ) {
    throw new Error("fewer than 2 tracks with a valid audio analysis");
  }

  axis.push( new Axis("x_tempo", min_x, max_x, 30.0, width*0.8) );
  axis.push( new Axis("y_dance", min_y, max_y, 30.0, height*0.8) );
  axis.push( new Axis("w_energy", min_w, max_w, 2, 10) );
  axis.push( new Axis("z_valence", min_z, max_z, 0.0, 1.0) );

  // 3. now its time to create all the particles
  for(let i=0; i<songList.length;i++) {

    // retrieve the song informations
    let id = songList[i]["id"]
    let tempo = songList[i]["tempo"];
    let danceability = songList[i]["danceability"];
    let energy = songList[i]["energy"];
    let valence = songList[i]["valence"];

    // now let's do some scaling and mapping
    let x, y, r, c;
    if( isMissingAudioFeatures( songList[i] ) ) {
      // "parking area" on the right of the graph, small grey dots
      x = width*0.8 + 80 + random(-40, 40);
      y = 30 + random( height*0.8 );
      r = MISSING_DATA_RADIUS;
      c = 0;
      NUM_MISSING_DATA++;
    } else {
      x = axis[0].getConverted( tempo );
      y = axis[1].getConverted( danceability );
      r = axis[2].getConverted( energy );
      c = axis[3].getConverted( valence );
    }

    particles.push( new Particle(id,
      x,y,r,c,
      songList[i]
    ));
    if( songList[i]["isrc"] || songList[i]["preview_url"] != null ) {
      NUM_VALID_PREVIEWS ++;
    }
  }

  // dopo aver creato tutte le particelle
  let maxR = 0;
  for (let i = 0; i < particles.length; i++) maxR = Math.max(maxR, particles[i].r);
  grid = new SpatialGrid(width, height, maxR * 2.1, particles.length);



  print( "We have ", particles.length, " songs but with ", NUM_VALID_PREVIEWS," valid preview" );

  let e = select('#num_songs');
  e.elt.textContent = particles.length ;
  select('#num_failed_previews').elt.textContent = 0;

  particleLookingForPlace = particles.length;
  loadingBar = new LoadingBar(
    width*0.5,
    height - 30,
    200,
    20,
    particles.length
  );

  fillGenreSuggestions();

  // FILTER BOX
  filterBox = new FilterBox( 20, 400, 100, 100, axis[0], axis[1], axis[2], axis[3]);

  DATASET_READY = true;
}

// called by a particle the first time Deezer says it has no preview for it
function registerNoPreview() {
  NUM_NO_PREVIEW++;
  select('#num_failed_previews').elt.textContent = NUM_NO_PREVIEW;
}

// stop the audio of every particle
function stopAllPlayback() {
  for(let i=0; i<particles.length; i++) {
    if( particles[i].song ) {
      particles[i].song.pause();
      particles[i].song = null;
    }
  }
}

// empty the "selected songs" list (and its table in the page)
function clearSavedSelection() {
  for(let i=0; i<SAVED_SONGS_OBJECTS.length; i++) {
    if( SAVED_SONGS_OBJECTS[i].song ) {
      SAVED_SONGS_OBJECTS[i].song.pause();
    }
  }
  SAVED_SONGS_OBJECTS = [];
  SAVED_SONGS_JSON = [];
  SAVED_SONGS_TABLE.innerHTML = "";
  select('#num_saved_songs').elt.textContent = 0;
  SAVE_SELECTION_BUTTON.disabled = true;
}

// put sliders and search bar back to their initial position
function resetFilterControls() {
  const mins = ["tempoMin", "danceMin", "energyMin", "valenceMin"];
  const maxs = ["tempoMax", "danceMax", "energyMax", "valenceMax"];
  mins.forEach( id => { document.getElementById(id).value = 0; } );
  maxs.forEach( id => { document.getElementById(id).value = 100; } );
  document.getElementById("searchBar").value = "";
  document.getElementById("genreBar").value = "";
  SEARCH_TEXT = "";
  SEARCH_GENRE = "";
}

// what we show in the canvas when there is no dataset
function drawEmptyState() {
  push();
  drawingContext.setLineDash([10, 10]);
  stroke(180);
  strokeWeight(2);
  noFill();
  rect(20, 20, width-40, height-40, 16);
  drawingContext.setLineDash([]);

  noStroke();
  fill(120);
  textAlign(CENTER, CENTER);
  textSize(22);
  text("Drop your Exportify .csv here", width*0.5, height*0.5 - 16);
  textSize(14);
  text("or choose one with the file selector above", width*0.5, height*0.5 + 16);
  pop();
}


// caption under the area where the tracks without audio analysis are collected
function drawMissingDataLabel() {
  if( NUM_MISSING_DATA === 0 ) return;
  push();
  noStroke();
  fill(120);
  textSize(12);
  textAlign(CENTER, TOP);
  text( "audio features\nnot available (" + NUM_MISSING_DATA + ")", width*0.8 + 80, height*0.8 + 50 );
  pop();
}

// DRAW ////////////////////////////////////////////////////////////////////////
function draw() {

  background(255);

  // nothing to draw until a dataset has been loaded
  if( !DATASET_READY ) {
    drawEmptyState();
    return;
  }

  computeSeparation();
  loadingBar.setCounter( particles.length- particleLookingForPlace );

  drawMissingDataLabel();

  // while the particles are still looking for their place we only draw them
  // (no overlay on top), plus the loading bar in the lower part of the canvas
  if( !EVERYTHING_ON_ITS_RIGHT_PLACE ) {
    for(let i=0; i<particles.length; i++) {
      particles[i].display();
    }
    loadingBar.display();
    return;
  }

	filterBox.updateFilters();



  for(let i=0; i<particles.length; i++) {
		// check if mouse inside only if particle is visible
		if( particles[i].visible ) {
	    particles[i].checkIfInside( mouseX, mouseY );
	    particles[i].playSongIfInside();
		}
  }


  for(let i=0; i<particles.length; i++) {
    particles[i].display();
  }

  // once we have drawn the particles, we can show the text
  for(let i=0; i<particles.length; i++) {
		//particles[i].showText( infoBox );
		particles[i].showText( INFO_BOX );
  }

	//filterBox.display();

} //end of DRAW

// Filter functions ************************************************************
function filterByValence( _min, _max) {
	for(let i=0; i<particles.length; i++) {
    if( particles[i].missingData ) continue; // no data: never filtered out
    let value = particles[i].getValence();
		if( value < _min || value > _max) {
			particles[i].filteredByValence = true ;
		}
  }
}

function filterByEnergy( _min, _max) {
	for(let i=0; i<particles.length; i++) {
    if( particles[i].missingData ) continue; // no data: never filtered out
    let value = particles[i].getEnergy();
		if( value < _min || value > _max) {
			particles[i].filteredByEnergy = true ;
		}
  }
}

function filterByDanceability( _min, _max) {
	for(let i=0; i<particles.length; i++) {
    if( particles[i].missingData ) continue; // no data: never filtered out
    let value = particles[i].getDanceability();
		if( value < _min || value > _max) {
			particles[i].filteredByDanceability = true ;
		}
  }
}

function filterByTempo( _min, _max) {
	for(let i=0; i<particles.length; i++) {
    if( particles[i].missingData ) continue; // no data: never filtered out
    let value = particles[i].getTempo();
		if( value < _min || value > _max) {
			particles[i].filteredByTempo = true ;
		}
  }
}

function resetFilterValence() {
	for(let i=0; i<particles.length; i++) {
		particles[i].filteredByValence = false ;
  }
}

function resetFilterEnergy() {
	for(let i=0; i<particles.length; i++) {
		particles[i].filteredByEnergy = false ;
  }
}

function resetFilterDanceability() {
	for(let i=0; i<particles.length; i++) {
		particles[i].filteredByDanceability = false ;
  }
}

function resetFilterTempo() {
	for(let i=0; i<particles.length; i++) {
		particles[i].filteredByTempo = false ;
	}
}

function resetFilterAll() {
	resetFilterValence();
	resetFilterEnergy();
	resetFilterDanceability();
	resetFilterTempo();
}

function resetFilteredByCenterClick() {
	for(let i=0; i<particles.length; i++) {
		particles[i].filteredByCenterClick = false ;
	}
}

// SEARCH FUNCTIONS ************************************************************
// Two search boxes: one for title / artist, one for genre. When both are filled
// a song must match both. Matching songs get the green outline (foundInSearch).
let SEARCH_TEXT = "";
let SEARCH_GENRE = "";

function resetSearch() {
	SEARCH_TEXT = "";
	applySearch();
}

function search( _string ) {
	SEARCH_TEXT = _string;
	applySearch();
}

function searchByGenre( _string ) {
	SEARCH_GENRE = _string;
	applySearch();
}

function applySearch() {
	const text  = SEARCH_TEXT.trim().toLowerCase();
	const genre = SEARCH_GENRE.trim().toLowerCase();
	const active = text !== "" || genre !== "";
	let found = 0;

	for(let i=0; i<particles.length; i++) {
		let match = active;
		if( match && text !== "" ) {
			const name   = particles[i].getName().toLowerCase();
			const artist = particles[i].getArtist().join(', ').toLowerCase();
			match = name.includes( text ) || artist.includes( text );
		}
		// "rock" also finds "post-rock", "indie rock", ...
		if( match && genre !== "" ) {
			match = particles[i].getGenres().some( g => g.toLowerCase().includes( genre ) );
		}
		particles[i].foundInSearch = match;
		if( match ) found++;
	}

	const e = document.getElementById("search_match_count");
	if( e ) e.textContent = active ? found + " song" + ( found === 1 ? "" : "s" ) + " found" : "";
}

// fills the suggestions of the genre box with the genres of the dataset,
// the most frequent first
function fillGenreSuggestions() {
	const counts = {};
	for(let i=0; i<particles.length; i++) {
		for( const g of particles[i].getGenres() ) {
			counts[g] = ( counts[g] || 0 ) + 1;
		}
	}
	const genres = Object.keys( counts ).sort( ( a, b ) => counts[b] - counts[a] || a.localeCompare( b ) );

	const list = document.getElementById("genre_list");
	list.innerHTML = "";
	for( const g of genres ) {
		const option = document.createElement("option");
		option.value = g;
		option.label = g + " (" + counts[g] + ")";
		list.appendChild( option );
	}
}

// PHYSICS FUNCTIONS ***********************************************************
function computeSeparation() {
  // ricostruisco la griglia: O(N)
  grid.clear();
  for (let i = 0; i < particles.length; i++) {
    grid.insert(i, particles[i].position.x, particles[i].position.y);
  }

  particleLookingForPlace = 0;
  for (let i = 0; i < particles.length; i++) {
    particles[i].separate(i, particles, grid);   // <-- nuova firma
    particles[i].applyFriction(0.5);
    particles[i].update();
    if (!particles[i].getStatus()) particleLookingForPlace++;
  }
  // ... il resto resta uguale

  if( !EVERYTHING_ON_ITS_RIGHT_PLACE) {
    //print("looking for a place: ", particleLookingForPlace);
    if( particleLookingForPlace == 0) {
      print( "everything is on its own place");
      EVERYTHING_ON_ITS_RIGHT_PLACE = true;
      for (let i = 0; i < particles.length; i++) {
        particles[i].settleDown();
      }
    }
  }
}

// OTHER FUNCS /////////////////////////////////////////////////////////////////
function mouseClicked() {
  getAudioContext().resume();
}

function keyPressed() {
}

function save_my_track_selection() {
	// if we are here it means we clicked on the "save songs" button so
	// 1. we have to collect all the saved songs data inside a JSON

	// the list is rebuilt from scratch at every export, so it contains exactly
	// the songs currently selected: no duplicates and no removed songs
	SAVED_SONGS_JSON = SAVED_SONGS_OBJECTS.map( saved => saved.particleRef.getSongInfo() );



	// save JSON
	//print("save json")
	//print( SAVED_SONGS_JSON )
	saveJSON(SAVED_SONGS_JSON, "mySavedPlaylist.json")
}


// this function has an erratic behaviour, try to find a way to solve this
function removeSavedSongFromTable( _event ) {

	// remove object from the saved songs list
	let song_id = _event["target"].getAttribute("song_id") ;
	//print( index )
	// traverse the saved songs list to find the corrisponding song to be removed
	for( let i=0; i < SAVED_SONGS_OBJECTS.length; i++) {
		if( SAVED_SONGS_OBJECTS[i].getId() == song_id) {
			// the dot in the graph gets its original colour back
			SAVED_SONGS_OBJECTS[i].particleRef.unsetSaved();
			SAVED_SONGS_OBJECTS.splice(i, 1)
			break;
		}
	}

	// remove also the song row from the table
	let rowToBeRemoved = _event["target"].parentNode;
	rowToBeRemoved.remove()

	// and also update the "saved song counter"
	let e = select('#num_saved_songs');
	e.elt.textContent = SAVED_SONGS_OBJECTS.length ;

	if( SAVED_SONGS_OBJECTS.length == 0) {
		SAVE_SELECTION_BUTTON.disabled = true;
	}

}


function mousePressed() {
  for (let i = 0; i < particles.length; i++) {
    if( !particles[i].getInside() || !particles[i].visible ) {
      continue;
    } else {

			if(mouseButton === CENTER) {
				particles[i].setFilteredByCenterClick();
			} else {
				// if we are here is because we have clicked woth LEFT button


	      // if song has not been saved previously,
				// collect the track inside the saved table
	      if( !particles[i].getSaved() ){
					particles[i].setSaved();

					// create a saved song instance a pass
					// + the index of the object inside the list
					// + reference to the particle inside the graph
					// + the DOM table ref
					// + the "saved songs object list" ref
					let savedSongObj = new SavedSong( SAVED_SONGS_OBJECTS.length, particles[i], SAVED_SONGS_TABLE, removeSavedSongFromTable);

					// put a reference to this very object inside the object array
					SAVED_SONGS_OBJECTS.push( savedSongObj );

					//print( SAVED_SONGS_OBJECTS.length );
					// update the text
					let e = select('#num_saved_songs');
					e.elt.textContent = SAVED_SONGS_OBJECTS.length ;
					SAVE_SELECTION_BUTTON.disabled = false;

	        break;
	      } else {
	        print( "you have already saved this song");
	        return;
	    	}
			}
    }

  }
}
