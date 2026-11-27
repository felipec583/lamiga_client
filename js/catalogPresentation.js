const PRODUCT_PRESENTATION_BY_NAME = {
  "Marraqueta (unidad)": {
    icon: "🥖",
    description: "Pan tradicional para el desayuno.",
  },
  "Hallulla (unidad)": {
    icon: "🍞",
    description: "Pan suave de consumo diario.",
  },
  "Pan amasado (unidad)": {
    icon: "🫓",
    description: "Pan de preparación artesanal.",
  },
  "Medialuna (unidad)": {
    icon: "🥐",
    description: "Masa horneada de sabor dulce.",
  },
  "Queque (porción)": {
    icon: "🍰",
    description: "Porción individual de queque.",
  },
  "Empanada de queso": {
    icon: "🥟",
    description: "Producto salado horneado.",
  },
};

const DEFAULT_PRODUCT_PRESENTATION = {
  icon: "🥖",
  description: "",
};

export function enrichCatalogProduct(productRow) {
  const presentation =
    PRODUCT_PRESENTATION_BY_NAME[productRow.name] ?? DEFAULT_PRODUCT_PRESENTATION;
  return {
    ...productRow,
    icon: presentation.icon,
    description: presentation.description,
  };
}