# Engines

You can add Go engines to Sabaki to play offline against an AI opponent. Sabaki
then acts as a graphical UI for any Go software that supports
[GTP (Go Text Protocol)](https://www.lysator.liu.se/~gunnar/gtp/).

Most of the Go engines support optional parameters to tune their capacities.
List of this parameters can be found in engine documentation.

## Analysis limit

By default, analysis of a position stops after 500 visits. Change _Limit
analysis by_ in the _Engines_ preferences to a time or another number of visits,
or to _No limit_ to analyze until you leave the position.

## Full game analysis

_Engines → Analysis_ offers _Off_, _Single Move_ (the position shown) and _Full
Game_, which analyzes the main line from start to end and needs an analysis
limit. The position you are looking at is taken next if it hasn't been done.

## KataGo

Sabaki can set up KataGo for you in _Preferences → KataGo_:

1. Download a program (or choose your own KataGo, e.g. installed with
   `brew install katago` on macOS) and the networks you want. The human-like
   network is needed for human-like opponents.
2. In the _Engines_ tab, pick the analysis engine: KataGo with one of its
   networks, or another engine of your list. _Toggle Analysis_ and games against
   KataGo use it.
3. In the _Engines_ tab, press _Add KataGo_ and choose a human-like opponent of
   a given rank or era, or a full strength one.

Attach the new engine like any other and assign it to Black or White. Sabaki
attaches the analysis engine along with it. Weakened engines can't be used as
analyzer.

## Other Engines

- [**Leela Zero**](http://zero.sjeng.org/): Download the latest appropriate
  version for you system (binary and source code available). Then get a network
  hash file, likely the [best network](http://zero.sjeng.org/best-network) is
  the one you want. This engine supports analysis as well.

  Arguments: `--gtp -w path/to/weightsfile`

- [**KataGo**](https://github.com/lightvector/KataGo): Download the latest
  appropriate version from releases page for you system with pretrained models.
  This engine supports analysis as well.

  Arguments: `gtp -model /path/to/model.txt.gz -config /path/to/gtp_example.cfg`

- [**GNU Go**](http://www.gnu.org/software/gnugo): There are binaries available
  for Windows. On Linux and macOS you can compile the engine from source. There
  are also
  [binaries for OS X 10.4.3 and above (universal binary) here](http://www.sente.ch/pub/software/goban/gnugo-3.7.11.dmg).

  Arguments: `--mode gtp`

- [**Pachi**](https://github.com/pasky/pachi): There are binaries available for
  Windows and Linux. The source code is available to compile the engine.

  Arguments: None

- [**Leela**](https://www.sjeng.org/leela.html): Download the _engine only
  (commandline/GTP engine)_ version.

  Arguments: `--gtp`

- [**AQ**](https://github.com/ymgaq/AQ): AQ is an open-source Go engine with
  level of expert players.

  Arguments: None

- [**Ray**](https://github.com/zakki/Ray): Ray is an open-source Go engine with
  level of expert players.

  Arguments: None
