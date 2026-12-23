
export type TbType = "asset" | "liability" | "equity" | "income" | "expense";
export type TbRow = { code: string; name: string; type: TbType; debit: number; credit: number };

export type BsLine = { code: string; name: string; amount: number };
