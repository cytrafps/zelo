"""Reconstruit voiture.html : voiture.src.html + fonds de carte repris de premier.html."""
import re, pathlib
ici = pathlib.Path(__file__).parent
cartes = re.findall(r'url\((data:image/webp;base64,[^)]+)\)', (ici.parent / 'premier.html').read_text())
s = (ici / 'voiture.src.html').read_text().replace('__CARTE_J__', cartes[0]).replace('__CARTE_N__', cartes[1])
(ici.parent / 'voiture.html').write_text(s)
