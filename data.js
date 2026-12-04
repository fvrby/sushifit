/* SushiFit — datos del tratamiento.
   Todo lo que cambia con el tiempo (remedios, dosis, pauta) vive en este archivo. */
window.SUSHIFIT = {
  nombre: 'Bayron',
  fechaReceta: '2026-12-02',

  /* Vasos de 250 ml para llegar a ~2 litros (indicación 6 de la pauta) */
  agua: { vasos: 8, mlPorVaso: 250 },

  /* Bitácora: lugares de aplicación y lo que se puede anotar de cada día. */
  sitios: ['Abdomen izq.', 'Abdomen der.', 'Muslo izq.', 'Muslo der.', 'Brazo izq.', 'Brazo der.'],
  apetitos: ['Poco', 'Normal', 'Mucho'],
  sintomas: ['Náuseas', 'Vómitos', 'Acidez', 'Estreñimiento', 'Diarrea', 'Dolor de cabeza', 'Cansancio', 'Mareo'],

  /* Momentos del día, en orden. Los que tienen comida salen de la pauta. */
  momentos: [
    { id: 'manana',    nombre: 'Mañana',           hora: 'Al despertar' },
    { id: 'desayuno',  nombre: 'Desayuno',         hora: '10:00 – 11:00' },
    { id: 'colacion1', nombre: 'Primera colación', hora: '' },
    { id: 'almuerzo',  nombre: 'Almuerzo',         hora: '14:00 – 15:00' },
    { id: 'colacion2', nombre: 'Segunda colación', hora: '16:00 – 17:00' },
    { id: 'once',      nombre: 'Once',             hora: '19:00 – 20:00' },
    { id: 'colacion3', nombre: 'Última colación',  hora: '22:00' },
    { id: 'noche',     nombre: 'Noche',            hora: 'Antes de dormir' },
    { id: 'libre',     nombre: 'Durante el día',   hora: 'Cuando te acomode' }
  ],

  /* Remedios.
     frecuencia: 'diaria' | 'semanal'
     meses: duración indicada (null = permanente)
     inicio: fecha en que lo empezaste (null = todavía no lo empiezas). Se puede cambiar en la app.
     porToma / unidad: cuánto se gasta en cada toma, para llevar el stock.
     bitacora: al marcarlo se anota dónde fue la aplicación y con qué dosis. */
  remedios: [
    { id: 'wegovy', grupo: 'receta', nombre: 'Wegovy', dosis: '0,25 mg', toma: '1 aplicación',
      indicacion: '1 aplicación a la semana', frecuencia: 'semanal', meses: null,
      icono: 'pen', color: 'teal', porToma: 1, unidad: 'dosis', bitacora: true, inicio: '2026-12-02' },

    { id: 'glafornil', grupo: 'receta', nombre: 'Glafornil XR', dosis: '750 mg', toma: '1 comprimido',
      indicacion: '1 comprimido en el desayuno y en la cena', frecuencia: 'diaria', momentos: ['desayuno', 'once'],
      meses: null, icono: 'tablet', color: 'aqua', porToma: 1, unidad: 'comprimidos', inicio: null },

    { id: 'rumada', grupo: 'receta', nombre: 'Rumada', dosis: '10/10 mg', toma: '1 tableta',
      indicacion: '1 tableta en la noche', frecuencia: 'diaria', momentos: ['noche'],
      meses: 3, icono: 'tablet', color: 'aqua', porToma: 1, unidad: 'tabletas', inicio: '2026-12-04' },

    { id: 'vitd', grupo: 'receta', nombre: 'Vitamina D', dosis: '50.000 UI', toma: '1 cápsula',
      indicacion: '1 cápsula a la semana', frecuencia: 'semanal', meses: 3,
      icono: 'softgel', color: 'sun', porToma: 1, unidad: 'cápsulas', inicio: '2026-12-04' },

    { id: 'heptamagnesio', grupo: 'receta', nombre: 'Heptamagnesio', dosis: '', toma: '2 cápsulas',
      indicacion: '2 cápsulas en la noche', frecuencia: 'diaria', momentos: ['noche'],
      meses: 3, icono: 'capsule', color: 'aqua', porToma: 2, unidad: 'cápsulas', inicio: null },

    { id: 'biotic', grupo: 'receta', nombre: 'Biotic', dosis: '', toma: '2 cápsulas',
      indicacion: '2 cápsulas en la mañana', frecuencia: 'diaria', momentos: ['manana'],
      meses: 1, icono: 'capsule', color: 'lime', porToma: 2, unidad: 'cápsulas', inicio: null },

    { id: 'cardo', grupo: 'receta', nombre: 'Cardo mariano', dosis: '', toma: '2 cápsulas',
      indicacion: '2 cápsulas en la mañana', frecuencia: 'diaria', momentos: ['manana'],
      meses: 3, icono: 'capsule', color: 'lime', porToma: 2, unidad: 'cápsulas', inicio: '2026-12-04' },

    { id: 'clorofila', grupo: 'receta', nombre: 'Clorofila', dosis: '', toma: '15 ml',
      indicacion: '15 ml en la mañana', frecuencia: 'diaria', momentos: ['manana'],
      meses: 1, icono: 'drop', color: 'lime', porToma: 15, unidad: 'ml', inicio: '2026-12-04' },

    /* Suplementos que ya tomabas. El momento del día lo puedes cambiar en la app. */
    { id: 'omega3', grupo: 'propio', nombre: 'Omega 3', dosis: '', toma: '',
      indicacion: 'Todos los días', frecuencia: 'diaria', momentos: ['desayuno'],
      meses: null, icono: 'softgel', color: 'sun', porToma: 1, unidad: 'cápsulas', inicio: '2026-12-02' },

    { id: 'multi', grupo: 'propio', nombre: 'Multivitamínico', dosis: '', toma: '',
      indicacion: 'Todos los días', frecuencia: 'diaria', momentos: ['desayuno'],
      meses: null, icono: 'tablet', color: 'sun', porToma: 1, unidad: 'comprimidos', inicio: '2026-12-02' },

    { id: 'proteina', grupo: 'propio', nombre: 'Proteína', dosis: '', toma: '',
      indicacion: 'Todos los días', frecuencia: 'diaria', momentos: ['libre'],
      meses: null, icono: 'shaker', color: 'rose', inicio: '2026-12-02' },

    { id: 'creatina', grupo: 'propio', nombre: 'Creatina', dosis: '10 g', toma: '10 g',
      indicacion: '10 g al día (la pauta indica subir a 10 g)', frecuencia: 'diaria', momentos: ['libre'],
      meses: null, icono: 'shaker', color: 'rose', inicio: '2026-12-02' }
  ],

  /* Pauta de alimentación, por momento del día. */
  comidas: {
    desayuno: {
      resumen: 'Pan Hi Low, huevos y un lácteo alto en proteínas',
      items: [
        '2 rebanadas de pan Hi Low',
        '2 a 3 huevos: revueltos, cocidos o en omelette con verduras',
        '1 porción de lácteo alto en proteínas'
      ]
    },
    colacion1: {
      resumen: 'Fruta, yogurt proteico y frutos secos',
      items: [
        '1 porción de fruta fresca',
        '1 yogurt alto en proteínas, sin azúcar y sin lactosa',
        '1 porción pequeña de frutos secos (almendras, nueces o maní natural)'
      ]
    },
    almuerzo: {
      resumen: 'Proteína magra, un acompañamiento y ensaladas',
      items: [
        'Carne magra, pollo o pescado como base del plato',
        'UN acompañamiento: 1 papa mediana, ¾ taza de quínoa cocida, o ¾ taza de arroz basmati o integral cocido',
        'Ensaladas y verduras a gusto',
        'Preparaciones al horno, a la plancha, cocidas o salteadas',
        'Aceite de oliva como aliño, en cantidad moderada'
      ]
    },
    colacion2: {
      resumen: 'Elige una alternativa',
      elegir: true,
      items: [
        '1 yogurt alto en proteínas, sin azúcar y sin lactosa',
        '1 batido de proteínas',
        '1 huevo cocido',
        '1 porción de fruta',
        '1 porción de frutos secos',
        '1 barra de proteínas'
      ]
    },
    once: {
      resumen: 'Pan Hi Low con proteína, verduras y queso',
      items: [
        '2 rebanadas de pan Hi Low',
        'Una proteína: pollo desmenuzado, carne magra, pescado o atún',
        'Verduras a elección',
        '1 porción de queso, idealmente bajo en grasas saturadas y sin lactosa'
      ]
    },
    colacion3: {
      resumen: 'Elige una alternativa',
      elegir: true,
      items: [
        'Batido de proteínas preparado con leche sin lactosa',
        '1 vaso de leche alta en proteínas sin lactosa',
        '1 yogurt alto en proteínas, sin azúcar y sin lactosa'
      ]
    }
  },

  objetivos: [
    'Disminuir progresivamente el porcentaje de grasa corporal.',
    'Mantener y favorecer el desarrollo de masa muscular.',
    'Mejorar el control de glicemia y perfil lipídico.',
    'Mantener una alimentación equilibrada, con adecuado aporte de proteínas.',
    'Favorecer la saciedad y evitar largos períodos sin comer.'
  ],

  indicaciones: [
    ['Proteínas', 'Priorizar su consumo durante todo el día para mantener la masa muscular, especialmente por el entrenamiento de fuerza.'],
    ['Carbohidratos', 'Incorporar las porciones indicadas de papa, quínoa o arroz en el almuerzo; no eliminarlos innecesariamente.'],
    ['Verduras', 'Consumir a diario una buena variedad, tanto crudas como cocidas.'],
    ['Frutas', 'Preferir fruta entera en lugar de jugos.'],
    ['Grasas saludables', 'Preferir aceite de oliva, palta, nueces y almendras.'],
    ['Hidratación', 'Subir de a poco el agua hasta llegar a unos 2 litros al día, ajustando según ejercicio y tolerancia.'],
    ['Lácteos', 'Preferir siempre alternativas sin lactosa y extra proteínas.'],
    ['Entrenamiento', 'Mantener la rutina de fuerza y comer algo con proteínas después de entrenar.'],
    ['Creatina', 'Aumentar a 10 gramos al día.']
  ]
};
