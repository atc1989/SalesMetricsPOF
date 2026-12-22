export type Leader = {
  id: number;
  /** The leader's 01 code, such as AGILA01. Expenses are logged against it. */
  name: string;
  isActive: boolean;
  /** Totals from the metrics table for the selected range. */
  sales: number;
  expense: number;
};

export type Expense = {
  id: number;
  zeroOne: string;
  expenseName: string;
  amount: number;
  expenseDate: string;
  remarks: string;
};

export type EncoderData = {
  targetRatio: number;
  leaders: Leader[];
  expenses: Expense[];
};
