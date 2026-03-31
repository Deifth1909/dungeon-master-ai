import express from 'express';
import cors from 'cors';
import { z } from "zod"; // Zod nos permite definir la estructura de datos
import { ChatOllama } from "@langchain/ollama";
import { PromptTemplate } from "@langchain/core/prompts";

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// 1. EL "MOLDE" ESTRICTO (ZOD)
// Aquí le decimos a la IA: "Me tienes que responder obligatoriamente con estos 4 datos"
const EsquemaDelJuego = z.object({
  narrativa: z.string().describe("La descripción épica y detallada de lo que acaba de suceder en la historia."),
  ubicacion: z.string().describe("El nombre del lugar donde se encuentra el jugador ahora mismo."),
  salud: z.number().describe("La salud del jugador del 0 al 100. Resta puntos si recibe daño."),
  inventario: z.array(z.string()).describe("Lista actualizada de los objetos que tiene el jugador.")
});

// 2. CONFIGURACIÓN DEL MODELO
// Usamos Llama 3.2, pero activamos .withStructuredOutput para forzar el uso del molde anterior
const llm = new ChatOllama({ 
    baseUrl: "http://localhost:11434", 
    model: "llama3.2", 
    temperature: 0.3, // Un poco más alto para que sea creativo con la historia
    format: "json" // <-- ESTO ES NUEVO: Le dice a Ollama desde el inicio que piense en código, no en texto libre.
}).withStructuredOutput(EsquemaDelJuego);

// 3. EL PROMPT (LAS REGLAS DEL JUEGO)
const prompt = PromptTemplate.fromTemplate(`
  Eres el Dungeon Master de una aventura de fantasía oscura.
  
  ESTADO ACTUAL DEL JUGADOR:
  - Ubicación: {ubicacion}
  - Salud: {salud}/100
  - Inventario: {inventario}

  ACCIÓN DEL JUGADOR: "{accion}"

  Tu trabajo es decidir qué pasa a continuación basándote en la acción del jugador. 
  ¿Tiene éxito? ¿Fracasa? ¿Encuentra un objeto? ¿Recibe daño?
  
  Actualiza la ubicación, la salud y el inventario lógicamente, y narra lo que sucede de forma inmersiva.
`);

// 4. NUESTRA BASE DE DATOS LOCAL (El Estado)
// Así empieza el jugador cuando arranca el servidor
let estadoJugador = {
    ubicacion: "Calabozo Húmedo",
    salud: 100,
    inventario: ["Antorcha apagada", "Ropa rasgada"]
};

// 5. LA API QUE RECIBE LAS ACCIONES
app.post('/api/jugar', async (req, res) => {
    const { accion } = req.body;
    
    try {
        console.log(`\nJugador intenta: "${accion}"... la IA está lanzando los dados 🎲`);
        
        // Creamos la cadena conectando el prompt con el modelo estructurado
        const cadena = prompt.pipe(llm);
        
        // Le pasamos el estado actual y la nueva acción
        const respuestaIA = await cadena.invoke({
            ubicacion: estadoJugador.ubicacion,
            salud: estadoJugador.salud,
            inventario: estadoJugador.inventario.join(", "),
            accion: accion
        });

        console.log("✅ ¡La IA terminó de pensar! Actualizando estado..."); 

        // ACTUALIZAMOS EL ESTADO OFICIAL CON LO QUE DECIDIÓ LA IA
        estadoJugador = {
            ubicacion: respuestaIA.ubicacion,
            salud: respuestaIA.salud,
            inventario: respuestaIA.inventario
        };

        // Le devolvemos todo a la interfaz (la narrativa para leer, y los stats para las barras de vida)
        res.json({
            narrativa: respuestaIA.narrativa,
            estado: estadoJugador
        });

    } catch (error) {
        console.error("Error del Dungeon Master:", error);
        res.status(500).json({ error: "El narrador perdió el hilo de la historia." });
    }
});

app.listen(3001, () => {
    console.log("🐉 Dungeon Master listo en el puerto 3001.");
});