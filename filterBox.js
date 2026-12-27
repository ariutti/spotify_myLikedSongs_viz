window.SCRIPT_VERSIONS = window.SCRIPT_VERSIONS || {}; window.SCRIPT_VERSIONS["filterBox.js"] = "20261221f";
class FilterBox {

	constructor(_x, _y, _w, _h,
		_axisA, _axisB, _axisC, _axisD
		//energyMin, energyMax,
		//danceabilityMin, danceabilityMax,
		//tempoMin, tempoMax
	) {

		this.pos  = createVector(_x, _y);
		this.size = createVector(_w, _h);

		// tempo sliders ***********************************************************
		this.axisTempo = _axisA;
		this.tempoMin  = _axisA.getDataMin();
		this.tempoMax  = _axisA.getDataMax();
		this.tempoSliderMin = select('#tempoMin');
		this.tempoSliderMax = select('#tempoMax');

		// danceability sliders ****************************************************
		this.axisDance = _axisB;
		this.danceMin  = _axisB.getDataMin();
		this.danceMax  = _axisB.getDataMax();
		this.danceSliderMin = select('#danceMin');
		this.danceSliderMax = select('#danceMax');

		// energy sliders **********************************************************
		this.axisEnergy = _axisC;
		this.energyMin  = _axisC.getDataMin();
		this.energyMax  = _axisC.getDataMax();
		this.energySliderMin = select('#energyMin');
		this.energySliderMax = select('#energyMax');

		// valence sliders *********************************************************
		this.axisValence = _axisD;
		this.valenceMin  = _axisD.getDataMin();
		this.valenceMax  = _axisD.getDataMax();
		this.valenceSliderMin = select('#valenceMin');
		this.valenceSliderMax = select('#valenceMax');

		// search bar **************************************************************
		//this.searchBar = select('#searchBar');
		this.searchBar = document.getElementById("searchBar");
		this.searchBar.oninput = (event) => {
			if( !event.target.value ) {
				resetSearch();
			} else {
				search( event.target.value );
			}
		};



		// genre box (same idea: "oninput" so a new FilterBox does not stack listeners)
		this.genreBar = document.getElementById("genreBar");
		this.genreBar.oninput = (event) => { searchByGenre( event.target.value ); };

		//this.valenceSliderMin.ionRangeSlider = function() {
		//	print(	this.value );
		//}

		//this.searchString = "";

		// numeric values next to the sliders: shown at once (the filters are
		// applied only when the particles are settled) and updated while dragging.
		// "oninput" (instead of addEventListener) so that creating a new FilterBox
		// for a new dataset does not stack up listeners.
		const sliders = [
			this.tempoSliderMin, this.tempoSliderMax,
			this.danceSliderMin, this.danceSliderMax,
			this.energySliderMin, this.energySliderMax,
			this.valenceSliderMin, this.valenceSliderMax
		];
		sliders.forEach( ( slider ) => {
			slider.elt.oninput = () => { this.readSliders(); this.showValues(); };
		});
		this.readSliders();
		this.showValues();
	}




	// reads the sliders (always 0-100) and converts them to values of the data range
	readSliders() {
		this.tempoMin = this.axisTempo.getDataValue( this.tempoSliderMin.value() );
		this.tempoMax = this.axisTempo.getDataValue( this.tempoSliderMax.value() );

		this.danceMin = this.axisDance.getDataValue( this.danceSliderMin.value() );
		this.danceMax = this.axisDance.getDataValue( this.danceSliderMax.value() );

		this.energyMin = this.axisEnergy.getDataValue( this.energySliderMin.value() );
		this.energyMax = this.axisEnergy.getDataValue( this.energySliderMax.value() );

		this.valenceMin = this.axisValence.getDataValue( this.valenceSliderMin.value() );
		this.valenceMax = this.axisValence.getDataValue( this.valenceSliderMax.value() );
	}

	// writes the numeric values next to the sliders (read-only <output> elements)
	showValues() {
		const show = ( id, value, decimals ) => {
			const e = document.getElementById( id );
			if( !e ) return;
			const text = value.toFixed( decimals );
			// touch the DOM only if something changed (this runs every frame)
			if( e.textContent !== text ) e.textContent = text;
		};
		show( "tempoMinValue",   this.tempoMin,   1 );
		show( "tempoMaxValue",   this.tempoMax,   1 );
		show( "danceMinValue",   this.danceMin,   2 );
		show( "danceMaxValue",   this.danceMax,   2 );
		show( "energyMinValue",  this.energyMin,  2 );
		show( "energyMaxValue",  this.energyMax,  2 );
		show( "valenceMinValue", this.valenceMin, 2 );
		show( "valenceMaxValue", this.valenceMax, 2 );
	}

	updateFilters() {
		this.readSliders();

		resetFilterTempo();
		filterByTempo( this.tempoMin, this.tempoMax );

		resetFilterDanceability();
		filterByDanceability( this.danceMin, this.danceMax );

		resetFilterEnergy();
		filterByEnergy( this.energyMin, this.energyMax );

		resetFilterValence();
		filterByValence(this.valenceMin, this.valenceMax );

		this.showValues();
	}

	display() {
		push();
		translate( this.pos.x, this.pos.y );
		stroke(0);
		fill(255);
		rect(0, 0, this.size.x, this.size.y);
		pop();
	}

};
