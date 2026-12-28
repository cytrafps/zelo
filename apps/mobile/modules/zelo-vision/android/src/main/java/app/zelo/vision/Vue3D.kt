package app.zelo.vision

import android.content.Context
import android.util.Log
import android.view.Choreographer
import android.view.Gravity
import android.view.Surface
import android.view.SurfaceView
import android.widget.TextView
import com.google.android.filament.Camera as CameraFilament
import com.google.android.filament.Engine
import com.google.android.filament.EntityManager
import com.google.android.filament.Filament
import com.google.android.filament.IndirectLight
import com.google.android.filament.LightManager
import com.google.android.filament.Renderer
import com.google.android.filament.Skybox
import com.google.android.filament.SwapChain
import com.google.android.filament.View
import com.google.android.filament.Viewport
import com.google.android.filament.android.DisplayHelper
import com.google.android.filament.android.UiHelper
import com.google.android.filament.gltfio.AssetLoader
import com.google.android.filament.gltfio.FilamentAsset
import com.google.android.filament.gltfio.FilamentInstance
import com.google.android.filament.gltfio.Gltfio
import com.google.android.filament.gltfio.ResourceLoader
import com.google.android.filament.gltfio.UbershaderProvider
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * La vue route en 3D (ADR 0014), rendue en natif par Filament : la voiture, la voie et ce que la caméra voit,
 * d'après [Scene3D.partagee]. Rien ne passe par le JavaScript, et la vidéo n'est jamais affichée (R412-6-2).
 * Style de la maquette docs/maquettes/mode-camera.html : fond clair, route grise, véhicules en volumes simples.
 */
class Vue3D(context: Context, appContext: AppContext) : ExpoView(context, appContext), Choreographer.FrameCallback {

    // Vue native sous React Native : ses enfants Android doivent être mesurés et placés par Android
    override val shouldUseAndroidLayout = true

    private val surface = SurfaceView(context)
    private val ui = UiHelper(UiHelper.ContextErrorPolicy.DONT_CHECK)
    private var r: Rendu? = null

    init {
        // Dans le guidage, la carte (MapLibre) a déjà sa propre surface : celle-ci doit passer devant elle,
        // les vues React Native (bandeau, boutons) restant au-dessus des deux.
        surface.setZOrderMediaOverlay(true)
        addView(surface, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        // Un échec du moteur (pilote graphique, modèle illisible) ne doit pas fermer l'app : la vue l'affiche
        val rendu = try { Rendu(context) } catch (t: Throwable) { echec(t); return }
        r = rendu
        ui.renderCallback = object : UiHelper.RendererCallback {
            override fun onNativeWindowChanged(s: Surface) = rendu.surface(s, display)
            override fun onDetachedFromSurface() = rendu.sansSurface()
            override fun onResized(largeur: Int, hauteur: Int) = rendu.taille(largeur, hauteur)
        }
        ui.attachTo(surface)
        Choreographer.getInstance().postFrameCallback(this)
    }

    override fun onDetachedFromWindow() {
        Choreographer.getInstance().removeFrameCallback(this)
        ui.detach()
        r?.fermer(); r = null
        super.onDetachedFromWindow()
    }

    private fun echec(t: Throwable) {
        Log.e("Vue3D", "Vue 3D indisponible", t)
        Choreographer.getInstance().removeFrameCallback(this)
        removeAllViews()
        addView(TextView(context).apply {
            text = "Vue 3D indisponible : ${t.message ?: t.javaClass.simpleName}"
            setTextColor(0xFF2A2926.toInt()); gravity = Gravity.CENTER; setPadding(48, 48, 48, 48)
        }, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    override fun doFrame(t: Long) {
        Choreographer.getInstance().postFrameCallback(this)
        if (ui.isReadyToRender) try { r?.image(t) } catch (e: Throwable) { r = null; echec(e) }
    }

    /** Tout ce qui appartient au moteur, créé à l'attachement et détruit au détachement. */
    private class Rendu(private val ctx: Context) {
        private val engine = run { Filament.init(); Gltfio.init(); Engine.create() }
        private val renderer: Renderer = engine.createRenderer()
        private val scene = engine.createScene()
        private val vue: View = engine.createView()
        private val camEntite = EntityManager.get().create()
        private val camera: CameraFilament = engine.createCamera(camEntite)
        private val soleil = EntityManager.get().create()
        private val ciel: Skybox
        private val lumiere: IndirectLight
        private val ecran = DisplayHelper(ctx)
        private var swap: SwapChain? = null
        private var portrait = true

        private val materiaux = UbershaderProvider(engine)
        private val chargeur = AssetLoader(engine, materiaux, EntityManager.get())
        private val ressources = ResourceLoader(engine)
        private val assets = ArrayList<FilamentAsset>()

        private val ego: FilamentInstance
        private val sol: FilamentInstance
        private val vehicules: Map<Scene3D.Modele, Array<FilamentInstance>>
        private val route: Array<FilamentInstance>
        private val lignes: Array<FilamentInstance>
        private val trajet: Array<FilamentInstance>
        private val m = FloatArray(16)

        init {
            val fond = lineaire(0xECEAE6)
            ciel = Skybox.Builder().color(fond[0], fond[1], fond[2], 1f).build(engine)
            scene.skybox = ciel
            lumiere = IndirectLight.Builder().irradiance(1, floatArrayOf(1f, 0.98f, 0.95f)).intensity(38_000f).build(engine)
            scene.indirectLight = lumiere
            LightManager.Builder(LightManager.Type.SUN).color(1f, 0.96f, 0.92f).intensity(90_000f)
                .direction(0.45f, -1f, -0.4f).castShadows(true).build(engine, soleil)
            scene.addEntity(soleil)
            vue.scene = scene
            vue.camera = camera
            vue.antiAliasing = View.AntiAliasing.FXAA
            camera.setExposure(16f, 1f / 125f, 100f)

            ego = charger("ego", 1)[0]
            sol = charger("sol", 1)[0]
            vehicules = mapOf(
                Scene3D.Modele.VOITURE to charger("voiture", Scene3D.MAX.getValue(Scene3D.Modele.VOITURE)),
                Scene3D.Modele.CAMION to charger("camion", Scene3D.MAX.getValue(Scene3D.Modele.CAMION)),
                Scene3D.Modele.DEUX_ROUES to charger("deux_roues", Scene3D.MAX.getValue(Scene3D.Modele.DEUX_ROUES)),
                Scene3D.Modele.PIETON to charger("pieton", Scene3D.MAX.getValue(Scene3D.Modele.PIETON)),
            )
            route = charger("route", Scene3D.BANDES)
            lignes = charger("ligne", 2 * Scene3D.BANDES)
            trajet = charger("trajet", Scene3D.BANDES_TRAJET)
            poser(sol, 0.0, -0.02, 20.0, 0.0, 400.0, 0.02, 400.0)
            poser(ego, 0.0, 0.0, EGO_Z, 0.0, 1.0, 1.0, 1.0)
        }

        /** Charge un modèle glb des assets du module en `n` exemplaires, ajoutés à la scène. */
        private fun charger(nom: String, n: Int): Array<FilamentInstance> {
            val octets = ctx.assets.open("zelo3d/$nom.glb").use { it.readBytes() }
            val tampon = ByteBuffer.allocateDirect(octets.size).order(ByteOrder.nativeOrder()).put(octets).also { it.flip() }
            val exemplaires = arrayOfNulls<FilamentInstance>(n)
            val a = chargeur.createInstancedAsset(tampon, exemplaires) ?: error("Modèle 3D illisible : $nom")
            ressources.loadResources(a)
            a.releaseSourceData()
            assets += a
            val rm = engine.renderableManager
            for (e in a.renderableEntities) {
                val i = rm.getInstance(e)
                rm.setCastShadows(i, nom != "sol" && nom != "route" && nom != "ligne" && nom != "trajet")
                rm.setReceiveShadows(i, true)
            }
            return Array(n) { k -> exemplaires[k]!!.also { scene.addEntities(it.entities); cacher(it) } }
        }

        private fun poser(i: FilamentInstance, x: Double, y: Double, z: Double, lacet: Double, sx: Double, sy: Double, sz: Double) {
            Scene3D.matrice(x, y, z, lacet, sx, sy, sz, m)
            val tm = engine.transformManager
            tm.setTransform(tm.getInstance(i.root), m)
        }

        private fun cacher(i: FilamentInstance) = poser(i, 0.0, -100.0, 0.0, 0.0, 1.0, 1.0, 1.0)

        fun surface(s: Surface, d: android.view.Display?) {
            swap?.let { engine.destroySwapChain(it) }
            swap = engine.createSwapChain(s)
            if (d != null) ecran.attach(renderer, d)
        }

        fun sansSurface() {
            ecran.detach()
            swap?.let { engine.destroySwapChain(it); engine.flushAndWait() }
            swap = null
        }

        fun taille(l: Int, h: Int) {
            vue.viewport = Viewport(0, 0, l, h)
            portrait = h > l
            camera.setProjection(if (portrait) 56.0 else 45.0, l.toDouble() / h, 0.5, 400.0, CameraFilament.Fov.VERTICAL)
        }

        fun image(t: Long) {
            val sc = swap ?: return
            val img = Scene3D.partagee.avancer(t)
            for ((modele, pool) in vehicules) {
                val poses = img.objets[modele].orEmpty()
                for (k in pool.indices) {
                    val p = poses.getOrNull(k)
                    if (p == null) cacher(pool[k]) else poser(pool[k], p.x, 0.0, p.z, p.lacet, 1.0, 1.0, 1.0)
                }
            }
            bandes(img.route, route, -0.006, 0.01)
            bandes(img.lignes, lignes, 0.004, 0.01)
            bandes(img.trajet, trajet, 0.012, 0.01)
            // Caméra de poursuite, comme la maquette : haute en portrait pour voir loin devant, plus basse en paysage
            if (portrait) camera.lookAt(-0.6, 18.0, 21.0, 0.6, 0.0, -10.0, 0.0, 1.0, 0.0)
            else camera.lookAt(0.0, 7.0, 13.0, 0.0, 0.0, -20.0, 0.0, 1.0, 0.0)
            if (renderer.beginFrame(sc, t)) {
                renderer.render(vue)
                renderer.endFrame()
            }
        }

        private fun bandes(poses: List<Scene3D.Pose>, pool: Array<FilamentInstance>, y: Double, epaisseur: Double) {
            for (k in pool.indices) {
                val p = poses.getOrNull(k)
                if (p == null) cacher(pool[k]) else poser(pool[k], p.x, y, p.z, p.lacet, p.largeur, epaisseur, p.longueur + 0.02)
            }
        }

        fun fermer() {
            sansSurface()
            for (a in assets) chargeur.destroyAsset(a)
            ressources.destroy()
            chargeur.destroy()
            materiaux.destroyMaterials()
            materiaux.destroy()
            engine.destroySkybox(ciel)
            engine.destroyIndirectLight(lumiere)
            engine.destroyEntity(soleil)
            engine.destroyCameraComponent(camEntite)
            engine.destroyView(vue)
            engine.destroyScene(scene)
            engine.destroyRenderer(renderer)
            engine.destroy()
            EntityManager.get().destroy(soleil)
            EntityManager.get().destroy(camEntite)
        }
    }

    companion object {
        /** Centre de notre voiture par rapport à la caméra (téléphone derrière le rétroviseur), en mètres vers l'avant. */
        const val EGO_Z = -0.4

        fun lineaire(rgb: Int): FloatArray = FloatArray(3) { k ->
            val c = ((rgb shr (16 - 8 * k)) and 255) / 255.0
            (if (c <= 0.04045) c / 12.92 else Math.pow((c + 0.055) / 1.055, 2.4)).toFloat()
        }
    }
}
