# Skyscrapers

A simple skyscrapers puzzle app. Try it out [here](https://gasmith.github.io/skyscrapers).

The skyscrapers puzzle is a [Latin square](https://en.wikipedia.org/wiki/Latin_square).
The values within the square represent the height of skyscrapers, and the clues along the edges indicate the number of skyscrapers visible from that vantage.

## URL Parameters

- `size`: grid size from `3` to `8` (default `5`)
- `difficulty`: `easy`, `hard`, or `extreme` for grids 5×5 and larger (default `easy`; smaller grids use `easy`)
- `config`: canonical puzzle definition

If no `config` is present, a new puzzle is generated and the URL is updated with its configuration.
