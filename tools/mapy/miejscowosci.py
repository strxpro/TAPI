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
        'reach': (0.9, 1.1, 2.03, 1.9),
        'river': 34,
        'grid': 3,
        'houses': (3, 30),
    },
    'pl-cieszyn': {
        # Between the market and the castle hill. The Olza runs 500 m to the west: both banks are here, with the station and the
        # square of Český Těšín, or the town would end in the middle of its own bridge.
        'center': (49.7487, 18.6300),
        'reach': (1.25, 1.2, 1.2, 1.3),
        'river': 34,
        'grid': 5,
        'houses': (5, 60),
    },
    'pl-pszczyna': {
        # The market and the castle. In the west the park with the bison, in the east the open-air museum and the station.
        'center': (49.9783, 18.9418),
        'reach': (1.15, 1.0, 1.1, 1.1),
        'river': 12,
        'grid': 4,
        'houses': (4, 40),
    },
    'pl-krakow': {
        # Between the old town, Kazimierz and Podgórze.
        'center': (50.0545, 19.9425),
        # West to Karma in Krupnicza, east to the Emalia factory in Zabłocie, each with 300 m of streets behind it.
        'reach': (1.16, 1.55, 1.84, 2.1),
        'river': 95,
        'grid': 7,
        'houses': (9, 180),
    },
    'it-bologna': {
        'center': (44.4940, 11.3435),
        'reach': (1.35, 1.1, 1.25, 1.25),
        'river': 12,
        'grid': 8,
        'houses': (12, 300),
    },
    'it-santa-teresa-gallura': {
        'center': (41.2405, 9.1885),
        'reach': (0.95, 1.05, 0.95, 1.05),
        'river': 12,
    },
}
