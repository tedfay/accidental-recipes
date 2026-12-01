/** View model for ingredient display in filter panels and the ingredients index. */
export interface IngredientSummary {
  id: string;
  name: string;
  path: string | null;
  category: string | null;
  alternateNames: string[];
}
