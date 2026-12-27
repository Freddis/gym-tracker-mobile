import {AuthUser} from '../../components/providers/AuthProvider/types/AuthUser';
import {EntryType} from '../../openapi-client';
import {MealAppEntry, WeightAppEntry} from '../../types/models/AppEntry';
import {CalorieGoalService} from '../CalorieGoalService/CalorieGoalService';
import {DrizzleDb} from '../drizzle';
import {EntryService} from '../EntryService/EntryService';
import {FoodUtility} from '../FoodUtility/FoodUtility';
import {AppCalorieGoalStats} from './types/AppCalorieGoalStats';
import {AppWeightGoalStats} from './types/AppWeightGoalStats';
import {WeightHistoryPeriod} from './types/WeightHistoryPeriod';


export class DashboardService {
  private readonly foodUtility = new FoodUtility();
  constructor(
    private readonly calorieGoalService: CalorieGoalService,
    private readonly entryService: EntryService,
    private readonly db: DrizzleDb
  ) {
  }

  async getCalorieGoal(user: AuthUser): Promise<AppCalorieGoalStats | null> {
    const calorieGoal = await this.calorieGoalService.getCalorieGoal(user);
    if (!calorieGoal) {
      return null;
    }
    const historySize = 30;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const historyFrom = new Date(today);
    historyFrom.setDate(historyFrom.getDate() - historySize);
    const from = new Date(calorieGoal.start);
    from.setHours(0, 0, 0, 0);
    const meals = await this.entryService.getEntries(this.db, user.id, {types: [EntryType.MEAL], date: from, limit: 10000});
    const todayText = today.toDateString();
    const todayMeals = meals.filter((x) => x.time.toDateString() === todayText).flatMap((x) => x.meal.food);
    const consumedCalories = this.foodUtility.getNutritionFacts(todayMeals);
    const map = new Map<string, MealAppEntry[]>();
    for (const meal of meals) {
      const date = meal.time.toDateString();
      const rows = map.get(date) ?? [];
      rows.push(meal);
      map.set(date, rows);
    }
    const historyAll = Array.from(map.entries()).map(([date, meals]) => ({
      date: new Date(date),
      value: this.foodUtility.getNutritionFacts(meals.flatMap((x) => x.meal.food)),
    }));
    const historyBeforeToday = historyAll.filter((x) => x.date < today);
    const history30Days = historyBeforeToday.filter((x) => x.date >= historyFrom);
    const averageCalories30days = history30Days.length > 0
      ? Math.round(history30Days.reduce((acc, x) => acc + x.value.calories, 0) / history30Days.length)
      : 0;
    const averageCalories = historyBeforeToday.length > 0
      ? Math.round(historyBeforeToday.reduce((acc, x) => acc + x.value.calories, 0) / historyBeforeToday.length)
      : 0;
    const result: AppCalorieGoalStats = {
      consumedCalories,
      averageCalories,
      averageCalories30days,
      goal: calorieGoal,
      history: history30Days,
      size: historySize,
    };
    return result;
  }

  async getWeightGoal(user: AuthUser, type: WeightHistoryPeriod = WeightHistoryPeriod.month): Promise<AppWeightGoalStats | null> {
    const daysMap: Record<WeightHistoryPeriod, number> = {
      [WeightHistoryPeriod.month]: 30,
      [WeightHistoryPeriod.halfYear]: 182,
      [WeightHistoryPeriod.year]: 365 * 3,
    };
    const daysAgo = daysMap[type];
    const day = 1000 * 60 * 60 * 24;
    const from = new Date(Date.now() - daysAgo * day);
    from.setHours(0, 0, 0, 0);
    const weightHistory: WeightAppEntry[] = await this.entryService.getEntries(
      this.db,
      user.id,
      {types: [EntryType.WEIGHT], date: from, limit: 10000}
    );
    if (weightHistory.length === 0) {
      return null;
    }
    const result: AppWeightGoalStats = {
      history: weightHistory,
      size: daysAgo,
      type: type,
    };
    return result;
  }
}
