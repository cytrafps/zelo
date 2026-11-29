"""Poids d'Ultra-Fast-Lane-Detection en entiers 8 bits (calcul en float) : 170 Mo → 43 Mo, sorties quasi identiques
(écart médian 0,4 px à 1280 de large sur la vidéo de montagne).

    python outils/quantifier_ufld.py ufld.tflite ../app/src/main/assets/ufld_culane.tflite
"""
import sys

from ai_edge_quantizer import quantizer, recipe

q = quantizer.Quantizer(sys.argv[1])
q.load_quantization_recipe(recipe.weight_only_wi8_afp32())
q.quantize().export_model(sys.argv[2], overwrite=True)
