// Point d'entrée de l'app. Les tâches de fond se définissent ici, pas dans une route : quand le système lance
// Zelo app fermée, rien ne s'affiche, et expo-router ne charge `app/_layout` qu'au premier rendu.
import '@/location/navigation-task';
import '@/partir/recalcul';
import '@/auto/tache';

// En dernier : enregistre l'app.
import 'expo-router/entry';
