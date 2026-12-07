# Project: File Uploader

A simple file uploader app for personal storage, demonstrating a use case for Prisma ORM and PostgreSQL. It is built using Node.js, Express, and PostgreSQL managed using Prisma ORM. This project serves as an implementation of The Odin Project's [File Uploader assignment](https://www.theodinproject.com/lessons/nodejs-file-uploader).

## Key build dependencies
### Core

- **Node.js**
- **Express**
- **Prisma ORM**
- **express-validator**
- **Passport (Local Strategy)**: with [`@quixo3/prisma-session-store`](https://github.com/kleydon/prisma-session-store) for implementing an express session store.
- **Multer** for handling file uploads using `multpart/form-data`

### Styling

- **EJS** — used in layouts & reusable templates
- **CSS** — vanilla CSS, scoped using [**Block, Element, Modifier** (BEM) naming methodology](https://bem.info/en/methodology/).

## Getting started

### Prerequisites

- Make sure you have npm (^11.x) and Node.js (^24.x) installed on your machine.
- Install PostgreSQL (^17.10) on your machine.

### Installation

Clone the repository:

```sh
git clone git@github.com:attritionxd-oss/odin-project-file_uploader.git
cd odin-project-file_uploader
```

Install dependencies:

```sh
npm install
```

Create a local PostgreSQL database:

- Follow the installation process for your machine
- Then configure a local environment variable file named `.env.development.local`. See `.env.example` for the expected environment variables.

Initialize Prisma Client:

```sh
npx prisma init --datasource-provider postgresql --output ../generated/prisma --generator-provider prisma-client-js --no-skills
```

> **Note**
> 
> The following commands are scripts created specifically for this project (see `package.json` for details). Each script has a corresponding `npx prisma ...` command, which uses the Node-native CLI flag `--env-file`, but avoids the use of additional packages like `dotenv`.

Generate the Prisma build artifacts:

```sh
npm run db:generate
```

Synchronize the database with the schema:

```sh
npm run db:push
```

Seed the database with some user data:

```sh
npm run db:seed
```

Start the dev server:

```sh
npm run dev
```

## Acknowledgements

This project was build as part of [The Odin Project FullStack JavaScript Curriculum](https://www.theodinproject.com/paths/full-stack-javascript).

