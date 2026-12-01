import {createUserTable} from '../models/userTable.js';
import {createProductsTable} from '../models/productTable.js';
import {createOrdersTable} from '../models/ordersTable.js';
import {createOrderItemTable} from '../models/orderItemsTable.js';
import {createPaymentsTable} from '../models/paymentsTable.js';
import {createShippingInfoTable} from '../models/shippinginfoTable.js';
import {createProductReviewsTable} from '../models/productReviewsTable.js';

export const createTable = async () => {
    try {
        await createUserTable();
        await createProductReviewsTable();
        await createOrdersTable();
        await createProductsTable();
        await createOrderItemTable();
        await createShippingInfoTable();
        await createPaymentsTable();
        console.log('All tables created successfully.');
    } catch (error) {
        console.error('Error creating tables:', error);

    }
}