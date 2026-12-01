# Valhalla avec le graphe routier du Grand Est et des Hauts-de-France embarqué (construit par
# build.sh en CI).
# Le service ne fait que lire ces fichiers : aucune construction au démarrage (0,4 s).
FROM ghcr.io/valhalla/valhalla-scripted@sha256:dc1af2bbb61dbc9b8fda66a10cd32eaa85cbf473d19506ff73c542053c479fbc
COPY data/valhalla.json data/valhalla_tiles.tar data/admins.sqlite data/timezones.sqlite data/default_speeds.json data/osm.state.txt /custom_files/
USER 65534:65534
EXPOSE 8002
# Deux fils de calcul : un trajet long ne bloque pas les autres.
ENTRYPOINT ["valhalla_service", "/custom_files/valhalla.json", "2"]
