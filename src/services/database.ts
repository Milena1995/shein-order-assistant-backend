import sqlite3 from "sqlite3";
import { open, Database } from "sqlite";
import path from "path";
import {
  OrderHistoryRow,
  ProcessedClient,
  EmailResult,
  Client,
} from "../types";

class DatabaseService {
  private db: Database<sqlite3.Database, sqlite3.Statement> | null = null;

  async initialize(): Promise<void> {
    try {
      // Create database file in the project root
      const dbPath = path.join(process.cwd(), "orders.db");
      console.log(`📁 Initializing database at: ${dbPath}`);

      this.db = await open({
        filename: dbPath,
        driver: sqlite3.Database,
      });

      // Create tables if they don't exist
      await this.createTables();
      console.log("✅ Database initialized successfully");
    } catch (error) {
      console.error("❌ Database initialization failed:", error);
      throw error;
    }
  }

  private async createTables(): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    // Check if we need to migrate the orders table
    await this.migrateOrdersTable();

    // Create clients table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create cart_links table to store client cart links
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS cart_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id TEXT NOT NULL,
        cart_url TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES clients (id) ON DELETE CASCADE
      )
    `);

    // Create orders table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        name TEXT NOT NULL,
        client_email TEXT NOT NULL,
        total_usd REAL NOT NULL,
        total_mur REAL NOT NULL,
        exchange_rate REAL NOT NULL,
        product_count INTEGER NOT NULL,
        email_success INTEGER NOT NULL,
        email_message_id TEXT,
        payment_status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id, client_email)
      )
    `);

    // Add payment_status column to existing orders table if it doesn't exist
    try {
      await this.db.exec(`
        ALTER TABLE orders ADD COLUMN payment_status TEXT DEFAULT 'pending'
      `);
    } catch (error) {
      // Column already exists, ignore error
    }

    // Create products table for detailed product information
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS order_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT NOT NULL,
        client_email TEXT NOT NULL,
        product_name TEXT NOT NULL,
        product_price TEXT NOT NULL,
        product_quantity INTEGER NOT NULL,
        raw_price TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders (id)
      )
    `);

    // Create order_cart_links table to store cart links for each order
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS order_cart_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT NOT NULL,
        client_email TEXT NOT NULL,
        cart_url TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders (id)
      )
    `);

    console.log("✅ Database tables created/verified");
  }

  private async migrateOrdersTable(): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      // Check if the orders table exists and has the old structure
      const tableInfo = await this.db.all(`PRAGMA table_info(orders)`);

      if (tableInfo.length > 0) {
        // Check if it has the old PRIMARY KEY structure
        const pkColumns = tableInfo.filter((col: any) => col.pk === 1);

        if (pkColumns.length === 1 && pkColumns[0].name === "id") {
          console.log("🔄 Migrating orders table to new structure...");

          // Backup existing data
          const existingOrders = await this.db.all(`SELECT * FROM orders`);

          // Drop the old table
          await this.db.exec(`DROP TABLE orders`);

          // Create the new table with composite primary key
          await this.db.exec(`
            CREATE TABLE orders (
              id TEXT NOT NULL,
              timestamp TEXT NOT NULL,
              name TEXT NOT NULL,
              client_email TEXT NOT NULL,
              total_usd REAL NOT NULL,
              total_mur REAL NOT NULL,
              exchange_rate REAL NOT NULL,
              product_count INTEGER NOT NULL,
              email_success INTEGER NOT NULL,
              email_message_id TEXT,
              payment_status TEXT DEFAULT 'pending',
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (id, client_email)
            )
          `);

          // Restore data
          for (const order of existingOrders) {
            await this.db.run(
              `INSERT INTO orders (
                id, timestamp, name, client_email, total_usd, total_mur,
                exchange_rate, product_count, email_success, email_message_id,
                payment_status, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                order.id,
                order.timestamp,
                order.name,
                order.client_email,
                order.total_usd,
                order.total_mur,
                order.exchange_rate,
                order.product_count,
                order.email_success,
                order.email_message_id,
                order.payment_status || "pending",
                order.created_at,
              ]
            );
          }

          console.log(
            `✅ Migrated ${existingOrders.length} orders to new structure`
          );
        }
      }
    } catch (error) {
      console.log("ℹ️  Orders table migration not needed or already completed");
    }
  }

  async saveOrder(
    orderId: string,
    processedClients: ProcessedClient[],
    emailResults: EmailResult[],
    clientsWithCartLinks?: Client[]
  ): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      await this.db.run("BEGIN TRANSACTION");

      const timestamp = new Date().toISOString();

      for (const client of processedClients) {
        if (!client.success || !client.data) continue;

        // Find corresponding email result
        const emailResult = emailResults.find(
          (result) => result.email === client.email
        );

        // Insert order record
        await this.db.run(
          `INSERT INTO orders (
            id, timestamp, name, client_email, total_usd, total_mur,
            exchange_rate, product_count, email_success, email_message_id, payment_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            timestamp,
            client.data.name,
            client.data.email,
            client.data.totalUsd,
            client.data.totalMur,
            client.data.exchangeRate,
            client.data.productCount,
            emailResult?.success ? 1 : 0,
            emailResult?.messageId || null,
            "pending", // Default payment status
          ]
        );

        // Insert product records
        for (const product of client.data.products) {
          await this.db.run(
            `INSERT INTO order_products (
              order_id, client_email, product_name, product_price,
              product_quantity, raw_price
            ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
              orderId,
              client.data.email,
              product.name,
              product.price,
              product.quantity,
              product.rawPrice,
            ]
          );
        }

        // Insert cart links if provided
        if (clientsWithCartLinks && client.data) {
          const clientWithLinks = clientsWithCartLinks.find(
            (c) => c.email === client.data!.email
          );
          if (clientWithLinks && clientWithLinks.cartLinks) {
            for (const cartUrl of clientWithLinks.cartLinks) {
              if (cartUrl.trim()) {
                await this.db.run(
                  `INSERT INTO order_cart_links (
                    order_id, client_email, cart_url
                  ) VALUES (?, ?, ?)`,
                  [orderId, client.data!.email, cartUrl.trim()]
                );
              }
            }
          }
        }
      }

      await this.db.run("COMMIT");
      console.log(`✅ Order ${orderId} saved to database`);
    } catch (error) {
      await this.db.run("ROLLBACK");
      console.error("❌ Failed to save order:", error);
      throw error;
    }
  }

  async getOrderHistory(): Promise<OrderHistoryRow[]> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const orders = await this.db.all<OrderHistoryRow[]>(
        `SELECT
          id, timestamp, name, client_email, total_usd, total_mur,
          exchange_rate, product_count, email_success, email_message_id, payment_status
        FROM orders
        ORDER BY timestamp DESC`
      );

      console.log(`📋 Retrieved ${orders.length} orders from database`);
      return orders;
    } catch (error) {
      console.error("❌ Failed to get order history:", error);
      throw error;
    }
  }

  async getOrderHistoryWithCartLinks(): Promise<
    (OrderHistoryRow & { cartLinks?: string[] })[]
  > {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const orders = await this.db.all<OrderHistoryRow[]>(
        `SELECT
          id, timestamp, name, client_email, total_usd, total_mur,
          exchange_rate, product_count, email_success, email_message_id, payment_status
        FROM orders
        ORDER BY timestamp DESC`
      );

      // Get cart links for each order
      const ordersWithLinks = await Promise.all(
        orders.map(async (order) => {
          const cartLinks = await this.db!.all(
            `SELECT cart_url FROM order_cart_links
             WHERE order_id = ? AND client_email = ?
             ORDER BY id`,
            [order.id, order.client_email]
          );

          return {
            ...order,
            cartLinks: cartLinks.map((link) => link.cart_url),
          };
        })
      );

      console.log(
        `📋 Retrieved ${ordersWithLinks.length} orders with cart links from database`
      );
      return ordersWithLinks;
    } catch (error) {
      console.error("❌ Failed to get order history with cart links:", error);
      throw error;
    }
  }

  async getOrder(id: string): Promise<OrderHistoryRow | null> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const order = await this.db.get<OrderHistoryRow>(
        `SELECT
          id, timestamp, name, client_email, total_usd, total_mur,
          exchange_rate, product_count, email_success, email_message_id, payment_status
        FROM orders
        WHERE id = ?`,
        [id]
      );

      return order || null;
    } catch (error) {
      console.error(`❌ Failed to get order ${id}:`, error);
      throw error;
    }
  }

  async deleteOrder(id: string): Promise<boolean> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      await this.db.run("BEGIN TRANSACTION");

      // Delete products first (foreign key constraint)
      await this.db.run("DELETE FROM order_products WHERE order_id = ?", [id]);

      // Delete order
      const result = await this.db.run("DELETE FROM orders WHERE id = ?", [id]);

      await this.db.run("COMMIT");

      const deleted = (result.changes || 0) > 0;
      if (deleted) {
        console.log(`✅ Order ${id} deleted from database`);
      } else {
        console.log(`⚠️ Order ${id} not found in database`);
      }

      return deleted;
    } catch (error) {
      await this.db.run("ROLLBACK");
      console.error(`❌ Failed to delete order ${id}:`, error);
      throw error;
    }
  }

  async getOrderProducts(orderId: string, clientEmail?: string) {
    if (!this.db) throw new Error("Database not initialized");

    try {
      let query = `
        SELECT product_name, product_price, product_quantity, raw_price
        FROM order_products
        WHERE order_id = ?
      `;
      const params: any[] = [orderId];

      if (clientEmail) {
        query += " AND client_email = ?";
        params.push(clientEmail);
      }

      query += " ORDER BY id";

      const products = await this.db.all(query, params);
      return products;
    } catch (error) {
      console.error(`❌ Failed to get products for order ${orderId}:`, error);
      throw error;
    }
  }

  async getOrderCartLinks(orderId: string, clientEmail?: string) {
    if (!this.db) throw new Error("Database not initialized");

    try {
      let query = `
        SELECT client_email, cart_url
        FROM order_cart_links
        WHERE order_id = ?
      `;
      const params: any[] = [orderId];

      if (clientEmail) {
        query += " AND client_email = ?";
        params.push(clientEmail);
      }

      query += " ORDER BY id";

      const cartLinks = await this.db.all(query, params);
      return cartLinks;
    } catch (error) {
      console.error(`❌ Failed to get cart links for order ${orderId}:`, error);
      throw error;
    }
  }

  // Client CRUD operations
  async saveClient(client: Omit<Client, "cartLinks">): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const now = new Date().toISOString();

      // Check if client already exists
      const existingClient = await this.db.get(
        "SELECT id FROM clients WHERE id = ?",
        [client.id]
      );

      if (existingClient) {
        // Update existing client
        await this.db.run(
          `UPDATE clients
           SET name = ?, email = ?, updated_at = ?
           WHERE id = ?`,
          [client.name, client.email, now, client.id]
        );
        console.log(`✅ Client ${client.name} updated in database`);
      } else {
        // Insert new client
        await this.db.run(
          `INSERT INTO clients (id, name, email, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          [client.id, client.name, client.email, now, now]
        );
        console.log(`✅ Client ${client.name} saved to database`);
      }
    } catch (error) {
      console.error(`❌ Failed to save client ${client.name}:`, error);
      throw error;
    }
  }

  async getAllClients(): Promise<Array<Omit<Client, "cartLinks">>> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const clients = await this.db.all(
        "SELECT id, name, email FROM clients ORDER BY name ASC"
      );
      return clients;
    } catch (error) {
      console.error("❌ Failed to get clients:", error);
      throw error;
    }
  }

  async getClientByName(
    name: string
  ): Promise<Omit<Client, "cartLinks"> | null> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const client = await this.db.get(
        "SELECT id, name, email FROM clients WHERE name = ?",
        [name]
      );
      return client || null;
    } catch (error) {
      console.error(`❌ Failed to get client ${name}:`, error);
      throw error;
    }
  }

  async searchClients(
    query: string
  ): Promise<Array<Omit<Client, "cartLinks">>> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const clients = await this.db.all(
        `SELECT id, name, email FROM clients
         WHERE name LIKE ? OR email LIKE ?
         ORDER BY name ASC`,
        [`%${query}%`, `%${query}%`]
      );
      return clients;
    } catch (error) {
      console.error(`❌ Failed to search clients with query ${query}:`, error);
      throw error;
    }
  }

  async updatePaymentStatus(
    orderId: string,
    clientEmail: string,
    status: "pending" | "paid" | "cancelled"
  ): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    try {
      const result = await this.db.run(
        `UPDATE orders
         SET payment_status = ?
         WHERE id = ? AND client_email = ?`,
        [status, orderId, clientEmail]
      );

      if (result.changes === 0) {
        throw new Error(
          `No order found with id ${orderId} and email ${clientEmail}`
        );
      }

      console.log(
        `✅ Updated payment status for order ${orderId}, client ${clientEmail} to ${status}`
      );
    } catch (error) {
      console.error(`❌ Failed to update payment status:`, error);
      throw error;
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.db = null;
      console.log("📁 Database connection closed");
    }
  }
}

// Create singleton instance
export const databaseService = new DatabaseService();
