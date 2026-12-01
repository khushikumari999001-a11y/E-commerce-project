import express from "express";
import {config} from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import fileUpload from "express-fileupload";
import {errorMiddleware} from "./middlewares/errorMiddleware.js"

const app = express();
config({path: "./config/config.env"});

const { createTable } = await import("./utils/createTable.js");
app.use(cors({
    origin:[process.env.FRONTEND_URL , process.env.DASHBOARD_URL],
    methods:["GET","POST","PUT","DELETE"],
    credentials:true
}));

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({extended:true}));

app.use(fileUpload({
    tempfileDir: "./uploads",
    useTempFiles: true
}));

createTable();

app.use(errorMiddleware)

export default app;