# Valhalla avec le graphe routier du Grand Est et des Hauts-de-France embarqué (construit par
# build.sh en CI).
# Le service ne fait que lire ces fichiers : aucune construction au démarrage (0,4 s).
# Version publiée, épinglée par tag et empreinte. build.sh lit cette ligne : le graphe est construit par la
# version qui le sert. Dependabot la met à jour ici seulement.
FROM ghcr.io/valhalla/valhalla-scripted:3.9.3@sha256:d438516425e785442562852d2f38d048478b6895bb15850491b81332f85bc4be
COPY data/valhalla.json data/valhalla_tiles.tar data/admins.sqlite data/timezones.sqlite data/default_speeds.json data/osm.state.txt /custom_files/
USER 65534:65534
EXPOSE 8002
# Deux fils de calcul : un trajet long ne bloque pas les autres.
ENTRYPOINT ["valhalla_service", "/custom_files/valhalla.json", "2"]
