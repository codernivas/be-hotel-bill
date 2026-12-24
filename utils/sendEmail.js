const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
});

exports.sendResetEmail = (to, link) =>
    transporter.sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to,
        subject: "Reset your password",
        text: `Use this link to set your password. It expires in 15 minutes.\n\n${link}\n\nIf you didn't ask for this, ignore this email.`
    });
