
import express from 'express';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
const port = process.env.PORT || 3000;

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Defined Schema for the Hackathon
const INVOICE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    invoiceNumber: { type: Type.STRING, description: "The invoice number found on the bill." },
    date: { type: Type.STRING, description: "The date of the invoice (YYYY-MM-DD)." },
    vendorName: { type: Type.STRING, description: "Name of the hospital, pharmacy, or issuer." },
    vendorAddress: { type: Type.STRING, description: "Address of the vendor." },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pageNumber: { type: Type.INTEGER, description: "Page number where item appears (starts at 1)." },
          description: { type: Type.STRING, description: "Item description." },
          quantity: { type: Type.NUMBER, description: "Quantity." },
          unitPrice: { type: Type.NUMBER, description: "Unit price." },
          totalAmount: { type: Type.NUMBER, description: "Total line item amount." },
        },
        required: ["pageNumber", "description", "totalAmount"],
      },
    },
    subTotal: { type: Type.NUMBER, description: "Sum of line items before tax." },
    taxAmount: { type: Type.NUMBER, description: "Total tax amount." },
    grandTotal: { type: Type.NUMBER, description: "Final total amount to be paid." },
    fraudIndicators: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of fraud indicators (font mismatch, whitener, etc.).",
    },
    isFraudSuspected: { type: Type.BOOLEAN, description: "True if fraud is suspected." },
    confidenceScore: { type: Type.NUMBER, description: "Confidence score (0-100)." },
  },
  required: ["invoiceNumber", "vendorName", "lineItems", "grandTotal", "isFraudSuspected"],
};

app.post('/api/extract', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const base64Data = req.file.buffer.toString('base64');
    const mimeType = req.file.mimetype;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: mimeType,
            },
          },
          {
            text: `Extract invoice data. 
            - Identify 'pageNumber' for every line item.
            - Ensure strict mathematical accuracy for totals.
            - Detect fraud (whitener, font mismatch).
            Return JSON.`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: INVOICE_SCHEMA,
      },
    });

    const data = JSON.parse(response.text);
    res.json(data);

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Failed to process document' });
  }
});

// http://localhost:3000/api/extract

app.listen(port, () => {
  console.log(`Health Assistant API listening on port ${port}`);
});
