/**
 * Generic repository interface
 */
export interface IRepository<T, TCreate> {
  /**
   * Creates a new entity
   * @param data - Entity data
   */
  create(data: TCreate): Promise<T>;

  /**
   * Creates multiple entities
   * @param data - Array of entity data
   */
  createMany(data: TCreate[]): Promise<{ count: number }>;

  /**
   * Finds an entity by ID
   * @param id - Entity ID
   */
  findById(id: bigint): Promise<T | null>;

  /**
   * Finds all entities
   */
  findAll(): Promise<T[]>;

  /**
   * Counts all entities
   */
  count(): Promise<number>;

  /**
   * Deletes all entities
   */
  deleteAll(): Promise<{ count: number }>;
}

/**
 * Transaction manager interface
 */
export interface ITransactionManager {
  /**
   * Executes operations within a transaction
   * @param operations - Function containing database operations
   */
  executeTransaction<T>(operations: () => Promise<T>): Promise<T>;
}
