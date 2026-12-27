window.SCRIPT_VERSIONS = window.SCRIPT_VERSIONS || {}; window.SCRIPT_VERSIONS["particle.js"] = "20261221f";
// PREVIEW LOOKUP (Deezer, via ISRC) /////////////////////////////////////////
// Gli URL di preview di Deezer scadono, quindi li chiediamo al momento del
// mouse over. Si usa JSONP (tag <script>) perche' l'API di Deezer non invia
// le intestazioni CORS. I risultati restano in memoria per la sessione.
// shows a message under the "Selected Songs" table (only used for problems)
function setPreviewStatus( _message, _isError ) {
  const e = document.getElementById("preview_status");
  if( !e ) return;
  e.textContent = _message;
  e.classList.toggle( "error", !!_isError );
}

// play() returns a Promise: if the browser refuses (e.g. autoplay policy) do
// not leave an unhandled rejection in the console
function safePlay( _audio ) {
  const p = _audio.play();
  if( p && typeof p.catch === "function" ) p.catch( () => {} );
}

const PREVIEW_TIMEOUT_MS = 6000;   // give up if Deezer does not answer in time
const previewCache = {};           // isrc -> url | null

function fetchPreviewUrl( isrc ) {
  if( isrc in previewCache ) {
    return Promise.resolve( previewCache[isrc] );
  }
  return new Promise( resolve => {
    const cb = "dz_" + Math.random().toString(36).slice(2);
    const s = document.createElement("script");
    let finished = false;
    let timer = null;

    // _cacheNull: remember a "not found" only when Deezer really said so;
    // network problems and timeouts are retried at the next hover
    const done = ( url, reason, _cacheNull ) => {
      if( finished ) return;
      finished = true;
      clearTimeout( timer );
      window[cb] = () => {};   // a late answer must not raise a ReferenceError
      s.remove();
      if( url ) {
        previewCache[isrc] = url;
      } else {
        if( _cacheNull ) previewCache[isrc] = null;
        console.warn( "[preview] ISRC " + isrc + ": " + reason );
      }
      resolve( url );
    };

    window[cb] = data => {
      if( data && data.preview ) {
        done( data.preview, "ok", true );
      } else if( data && data.error ) {
        // Deezer answered, but it does not know the track
        done( null, "Deezer says: " + JSON.stringify( data.error ), true );
      } else {
        done( null, "the answer has no preview field", true );
      }
    };
    s.onerror = () => done( null, "request failed or blocked (network, adblock, firewall?)", false );
    timer = setTimeout( () => done( null,
      "no valid answer from Deezer within " + PREVIEW_TIMEOUT_MS / 1000 + " s "
      + "(the response may not be JSONP: open the request URL in a tab to see it)", false ),
      PREVIEW_TIMEOUT_MS );

      s.src = "https://api.deezer.com/track/isrc:" + isrc + "?output=jsonp&callback=" + cb;
      document.head.appendChild( s );
  });
}


class Particle {

  constructor(_id, _x, _y, _r, _c,
    _data
  )
  {
    this.id = _id;
    this.missingData = isMissingAudioFeatures( _data ); // see datasetLoader.js
    // data point stuff
    this.data = _data;

    // audio stuff
    this.song;
    this.loadingPreview = false;
    this.noPreview = false; // Deezer has no preview for this track
    this.isInside = false;

    // graphics stuff
    this.c = _c;
    //this.visited = false;

    // physics stuff
    this.r = _r;
    this.mass = this.r*2;
    this.position = createVector( _x, _y );
    this.velocity = createVector(0, 0);
    this.acceleration = createVector(0, 0);
    this.maxForce = 100;
    this.maxSpeed = 2;
    this.readyToSettle = false;
    this.settled = false;

    // data retrieval by interaction stuff
    this.saved = false;


    // filters stuff
    // The particle should be visible if
    // + not filtered by Tempo;
    // + not filtered by Danceability;
    // + not filtered by Energy;
    // + not filtered by Valence;
    this.filteredByTempo = false;
    this.filteredByDanceability = false;
    this.filteredByEnergy  = false;
    this.filteredByValence = false;
    this.filteredByCenterClick = false;
    this.visible = true;

    // search stuff
    this.foundInSearch = false;
  }

  // LOAD THE SONG /////////////////////////////////////////////////////////////
  // this function must be called only if the preview URL is not null
  loadTheSong( _callback ) {
    let songURL;
    if( LOAD_LOCAL_MP3 ) {
      songURL = "/previews/".concat( this.data.id );
      songURL = songURL.concat( ".mp3" );
    } else {
      songURL = this.data.preview_url;
    }
    this.song = loadSound(songURL, _callback );
    this.song.setLoop( true );
  }

  // DISPLAY ///////////////////////////////////////////////////////////////////
  display() {

    // update visibility status
    this.visible = true;
    if( this.filteredByTempo || this.filteredByDanceability || this.filteredByEnergy || this.filteredByValence || this.filteredByCenterClick ) {
      this.visible = false;
    }


    push();

    translate( this.position.x, this.position.y );

    if( this.settled ) {
      // if the particle already has found its spot
      // then, display it with graph colours

      if( this.isInside ) {
        strokeWeight(4);
      } else {
        if( this.foundInSearch ) {
          strokeWeight(4);
        } else {
          noStroke();
        }
      }

      let interColor = lerpColor(COLOR_FROM, COLOR_TO, this.c);
      if( !this.saved ) {
        if( this.foundInSearch ) {
          stroke(50, 255,0);
        }
        interColor.setAlpha( 255 );
        fill( interColor );
      } else {
        interColor.setAlpha( 25 );
        stroke(0)
        fill( interColor );
      }

      if( !this.hasPreviewSource() || this.noPreview ) {
        fill(0);
      }

      // no audio analysis available: neutral grey
      if( this.missingData && !this.saved ) {
        fill(215);
        stroke(110);
        strokeWeight( this.isInside ? 4 : 1.5 );
      }



    } else if( this.readyToSettle ) {
      // it is grey if it is ready to settle down
      stroke(255);
      strokeWeight(1);
      fill(175);
    } else {
      // the particle is red if not settled down yet
      stroke(255);
      strokeWeight(1);
      fill(255,0,0);
    }

    // but, if particle has been filtered out, don't show it
    if( this.visible ) {
      ellipse(0, 0, this.r*2, this.r*2);
    } // if visible;

    // showCenter
    // strokeWeight(2);
    // stroke(120)
    // point( 0,0 )

    pop();
  }

  showText( _infoBoxElement ) {
    if( this.isInside && this.visible) {
      let text = this.data.name + "</br>" + this.data.artist.join(', ') + "</br>"
                 + ( this.missingData ? "audio features not available" : this.data.tempo );
      _infoBoxElement.innerHTML = text;
      _infoBoxElement.setAttribute("style", "display:block");
    }
  }


  /*
  // old way of doing
  showText( _infoBox ) {
  if( this.isInside && this.visible) {
  let text = this.data.name + "\n" + this.data.artist.join(', ') + "\n" + this.data.tempo;
  _infoBox.update( text );
  _infoBox.display();
  }
  }
  */

  // true if we can obtain a preview for this track (ISRC or stored URL)
  hasPreviewSource() {
    return !!( this.data.isrc || this.data.preview_url );
  }

  // resolves with the preview URL to play (or null if there is none).
  // Preferisce l'ISRC (URL sempre fresco) rispetto a un preview_url salvato
  // nel JSON, che potrebbe essere scaduto.
  resolvePreviewUrl() {
    if( LOAD_LOCAL_MP3 ) {
      return Promise.resolve( "/previews/".concat( this.id ).concat( ".mp3" ) );
    }
    if( this.data.isrc ) {
      // if Deezer has nothing, fall back to a preview_url saved in the JSON (if any)
      return fetchPreviewUrl( this.data.isrc ).then( url => {
        url = url || this.data.preview_url || null;
        // black only if Deezer really answered "not found" (not on network errors)
        if( !url && previewCache[this.data.isrc] === null && !this.noPreview ) {
          this.noPreview = true;
          registerNoPreview();
        }
        if( url ) {
          setPreviewStatus( "", false );
        } else {
          setPreviewStatus( "No preview available for \"" + this.data.name + "\" (details in the console, F12).", true );
        }
        return url;
      });
    }
    return Promise.resolve( this.data.preview_url || null );
  }

  playSongIfInside() {
    if( !this.hasPreviewSource() ) {
      return;
    }

    if( this.isInside ) {
      if( this.song ) {
        safePlay( this.song );
      } else if( !this.loadingPreview ) {
        // this method runs every frame: avoid sending a new request each time
        this.loadingPreview = true;
        this.resolvePreviewUrl().then( url => {
          this.loadingPreview = false;
          // no preview found, or the mouse already left the particle
          if( !url || !this.isInside || this.filteredByCenterClick ) {
            return;
          }
          this.song = new Audio( url );
          this.song.loop = true; // song will loop if mouse over
          safePlay( this.song );
        });
      }
    } else {
      if( this.song ) {
        this.song.pause();
      }
    }
  }



  checkIfInside( _mouseX, _mouseY ) {
    if( dist( _mouseX, _mouseY, this.position.x, this.position.y) < this.r) {
      // if we are here it means mouse is inside the particle
      if( !this.isInside ) {
        this.isInside = true;
        //this.visited = true;
        //print( "inside" )
      }
    } else {
      // if we are here it means mouse is outside the particle
      if( this.isInside ) {
        this.isInside = false;
        //print("outside")
      }
    }
  }

  // SETTERS ///////////////////////////////////////////////////////////////////
  settleDown() {
    this.settled = true;
    //this.readyToSettle = true;
  }

  setVisible( _value ) { this.visible = _value; }

  setSaved() { this.saved = true; }
  unsetSaved() { this.saved = false; }

  setFilteredByCenterClick() {
    this.filteredByCenterClick = true;
    if( this.song ) {
      this.song.pause();
      this.song = null;
    }
  }

  /*
  resetVisited() {
  this.saved = false;
  }
  */




  // GETTERS ///////////////////////////////////////////////////////////////////
  getId() { return this.data.id; }
  getPreviewUrl() { return this.data.preview_url; }
  getName() { return this.data.name; }
  getArtist() { return this.data.artist; }
  getGenres() { return Array.isArray( this.data.genres ) ? this.data.genres : []; }
  //getAlbum() {}

  getValence() { return this.data.valence; }
  getTempo() { return this.data.tempo; }
  getDanceability() { return this.data.danceability; }
  getEnergy() { return this.data.energy; }

  getSongInfo() {
    //print( "you are inside particle ", this.id, "(", this.name,",",this.artists,")")
    return this.data;
  }

  getRadius() { return this.r; }
  getStatus() { return this.readyToSettle; }


  getSaved() { return this.saved; }
  getInside() { return this.isInside; }
  getVisible() { return this.visible; }
  //getVisited() { return this.visited; }

  // PHYSICS STUFF /////////////////////////////////////////////////////////////
  applyForce(_force) {
    // We could add mass here if we want A = F / M
    let f = _force.copy()
    f.div( this.mass );
    this.acceleration.add( f );
  }

  applyFriction( c ) {
    let friction = this.velocity.copy();
    friction.mult(-1.0);
    friction.normalize();
    friction.mult(c*1.0);
    this.applyForce( friction );
  }

  // Separation(method checks for nearby vehicles and steers away) ///////////////////////////////////////////////////////
  // ref: look for "separation": https://natureofcode.com/book/chapter-6-autonomous-agents/
  separate(myIndex, others, grid) {
    if (this.settled) return;

    const px = this.position.x, py = this.position.y;
    const cx = grid.cellX(px), cy = grid.cellY(py);
    let sumX = 0, sumY = 0, count = 0;

    const y0 = Math.max(0, cy - 1), y1 = Math.min(grid.rows - 1, cy + 1);
    const x0 = Math.max(0, cx - 1), x1 = Math.min(grid.cols - 1, cx + 1);

    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        for (let j = grid.head[gy * grid.cols + gx]; j !== -1; j = grid.next[j]) {
          if (j === myIndex) continue;
          const o = others[j];

          const minDist = this.r + o.r * 1.1;           // stessa formula di prima
          let dx = px - o.position.x;
          let dy = py - o.position.y;
          let d2 = dx * dx + dy * dy;
          if (d2 >= minDist * minDist) continue;

          if (d2 === 0) {                                // stessa identica posizione
            dx = random(0.1, 0.2);
            dy = random(0.1, 0.2);
            d2 = dx * dx + dy * dy;
          }
          // prima: unit(diff) / d  ==  diff / d²
          sumX += dx / d2;
          sumY += dy / d2;
          count++;
        }
      }
    }

    if (count === 0) {
      this.readyToSettle = true;
      return;
    }

    // direzione desiderata a velocità massima (come sum.normalize().mult(maxSpeed))
    const mag = Math.hypot(sumX, sumY);
    let desX = 0, desY = 0;
    if (mag > 0) {
      desX = (sumX / mag) * this.maxSpeed;
      desY = (sumY / mag) * this.maxSpeed;
    }

    // steering = desired - velocity, limitato a maxForce
    let sx = desX - this.velocity.x;
    let sy = desY - this.velocity.y;
    const sm = Math.hypot(sx, sy);
    if (sm > this.maxForce) {
      sx *= this.maxForce / sm;
      sy *= this.maxForce / sm;
    }

    // applyForce senza creare vettori
    this.acceleration.x += sx / this.mass;
    this.acceleration.y += sy / this.mass;
  }

  // Method to update position
  update() {
    if( ! this.settled ) {
      // Update velocity
      this.velocity.add( this.acceleration );
      // Limit speed
      this.velocity.limit( this.maxSpeed );
      this.position.add( this.velocity );
      // Reset accelertion to 0 each cycle
      this.acceleration.mult(0.0);
    } else {
      // no need to update position if already separated
    }
  }

  /*
  // Wraparound
  borders() {
  if ( this.position.x < - this.r) this.position.x = width+this.r;
  if ( this.position.y < - this.r) this.position.y = height+this.r;
  if ( this.position.x > width+this.r) this.position.x = -this.r;
  if ( this.position.y > height+this.r) this.position.y = -this.r;
  }
  */



};
