# OptiMind documentation

- [Installation and local configuration](../README.md#quick-start)
- [AI, Google and email integrations](../README.md#optional-integrations)
- [Interface languages and translation files](language.md)
- [Build and test commands](../README.md#build-and-test)

## Source layout

- [Client](../client/) contains the React interface, role-based navigation, translation files and frontend tests.
- [Backend](../backend/) contains the Express API, workflow services, scheduled tasks, document templates and backend tests.
- [Prisma schema](../backend/prisma/schema.prisma) defines the current PostgreSQL tables and relationships.
- [AI agent routes](../backend/routes/agents.js) register the chatbot, purchase, analytics, approval, supplier and document agents. When the backend is running, the agent list is available at [localhost:4000/api/agents/list](http://localhost:4000/api/agents/list).

## Diagrams

These PlantUML files describe the application and its main workflows.

- [System architecture](diagrams/system-architecture.puml)
- [Use cases by role](diagrams/use-case-system.puml)
- [Database relationships](diagrams/erd-system.puml)
- [Purchase request approval and conversion to order](diagrams/sequence-request-approval-to-po.puml)
- [Supplier delivery, receipt and discrepancies](diagrams/sequence-supplier-delivery-grn-discrepancy.puml)
- [Supplier invoices and payments](diagrams/sequence-finance-invoice-payment.puml)
- [Budget forecasts and adjustments](diagrams/sequence-budget-forecast-adjustment.puml)
