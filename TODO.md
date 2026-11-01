# TODO

## GRAPHICS and STYLE
* [ONGOING] change fonts;

## UPLOAD and GRAPH
* find a way to display edges that connects the active particle to all the other particles that share the same artist (e metti tutto il resto in opacità);
* find a way to display a grid;
* add arrows to the axis;
* add name to the axis;
* aggiusta il volume della traccia basandoti sul valore di loudness;
* Inoltre, il parser del JSON appena caricato, dovrebbe controllare l'esistenza dei campi X e Y e, in caso esistano, evitare di fare il "cirle-packing" dei pallozzi ma usare le coordinate esistenti (https://p5js.org/reference/#/p5/createFileInput, https://p5js.org/reference/#/p5.Element/drop);
* aggiungi due cerchietti colorati nella legenda per rappresentare il massimo e il minimo della valenza e energia;
* elimina i duplicati delle canzoni se hanno stesso titolo e stesso artista.
* trova un modo per eliminare il passaggio di conversione da CSV a JSON con pyton. Ad esempio, fai inmodo che la conversione avvenga in javascript. così elimini la necessità di usare python.
* [ONGOING - CLAUDE] aggiungi uno step di caricamento iniziale del JSON tramite drag-and-drop.

## SEARCH and FILTERS
* [ONGOING] add a div just below the canvas in order to display the `name`, `artists` and `tempo` fields of the track you are in over on;
* fai in modo che la ricerca possa avvenire anche per Genere oltre che per Album o artista o titolo.
* [ONGOING - CLAUDE] add numeric vaules to the filters values in order for the uset to know

## NAVIGATION
* add a new column inside the "selected song" table where to put a link to listen to the song from spotify website;


* [DONE] change the behaviour of visited to saved (i pallozzi diventano opachi solo se li hai salvati);
* [DONE] add a counter to keep track of all the saved songs and maybe a <div> where to list them also;
* [DONE] add instruction inside the HTML page;
* [DONE] find a way to loop the song when in over;
* [DONE] inserire un campo di testo dove l'utente possa digitare nome del brano e dell'artista per fare una ricerca di tutti i pallozzi che abbiano le caratteristiche compatibili (input: https://p5js.org/reference/#/p5/input);
* [DONE] usa un modo per filtrare i brani in base al loro BPM o alla loro "danzabilità" (magari usando degli sliders: https://p5js.org/reference/#/p5/createSlider)
* [DONE] grey out the "save playlist" button if you have not saver any tracks!

* [NOT NEEDED ANYMORE] add a popup to alert the user a new song has been added to the saved list;


# BUGS al 31/10/2026

[DONE] Bug in Particle.update(): usa this.maxspeed (minuscolo), ma la proprietà è this.maxSpeed. Il risultato è undefined, quindi velocity.limit(undefined) non limita nulla.

Dati sporchi: ci sono brani con tempo: 0, danceability: 0 e valence: 0 (es. “Nature’s Ratio”, “When I See Scissors…”, “Small Memory”). Falsano gli estremi degli assi, e quindi la scala. Ci sono anche titoli e artisti con caratteri Unicode corrotti molto lunghi, e vari duplicati (stessa traccia in album diversi, es. “Bang”, “Cannonball”, “Flash”, “Calentita”).

Performance: separate() confronta ogni particella con tutte le altre (O(n²)) a ogni frame, con ~2.000 brani. Inoltre display() viene chiamato due volte per frame quando le particelle sono assestate.

[DONE] checkIfInside(_mouseX, _mouseY) usa mouseY globale invece del parametro. Funziona, ma è incoerente.

Lingua: commenti misti italiano/inglese.

Versioni: index.html carica gli script con ?v=20261017b, mentre i file dichiarano 20261017c. Il controllo versioni in datasetLoader.js lo segnalerà come file vecchi.

Asse y: nella canvas, y cresce verso il basso, quindi danceability alta sta in basso.
