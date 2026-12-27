import {CalorieGoal, ConsumedCalories} from '../../../openapi-client';

export interface AppCalorieGoalStats {
  consumedCalories: ConsumedCalories;
  averageCalories: number;
  averageCalories30days: number;
  goal: CalorieGoal;
  history: {date: Date, value: ConsumedCalories}[];
  size: number;
}
