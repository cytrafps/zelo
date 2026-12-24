// Point d'entrée. Les tâches sans écran s'enregistrent ici, et pas dans une route : expo-router ne charge
// `app/_layout` qu'au premier rendu, qui n'a pas lieu quand Android lance l'app en arrière-plan.
import '@/location/navigation-task';
import '@/partir/recalcul';
import '@/auto/tache';

import 'expo-router/entry';
