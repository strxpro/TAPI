"""
The example towns. `center` (lat, lng): about the middle, the same places as in src/view/map/cities.ts.

`reach`: how many kilometres from the middle the map kept in the app goes: west, north, east, south.
`river`: about how wide the river is, metres.
`grid`: how many units (0.38 m) are one number, more for a dense town. `houses`: how coarse its houses are: units and the smallest one, m².
"""

TOWNS = {
    'pl-skoczow': {
        'center': (49.8012, 18.7885),
        # Down to the by-road at Wiślica in the south-east, where Truckbar stands.
        'reach': (0.9, 1.1, 1.9, 1.75),
        'river': 34,
        'grid': 3,
        'houses': (3, 30),
    },
    'pl-krakow': {
        # Between the old town, Kazimierz and Podgórze.
        'center': (50.0545, 19.9425),
        'reach': (0.95, 1.55, 1.7, 2.1),
        'river': 95,
        'grid': 6,
        'houses': (7, 130),
    },
    'it-bologna': {
        'center': (44.4940, 11.3435),
        'reach': (1.35, 1.1, 1.25, 1.25),
        'river': 12,
        'grid': 6,
        'houses': (7, 130),
    },
    'it-santa-teresa-gallura': {
        'center': (41.2405, 9.1885),
        'reach': (0.95, 1.05, 0.95, 1.05),
        'river': 12,
    },
}
