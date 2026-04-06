const { expect } = require("chai");
const { ethers } = require("hardhat");


describe("BookRegistry", function () {
  let registry;
  let owner, user1, user2;

  // Redeploy limpio antes de cada test para aislar el estado
  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();
    const BookRegistry = await ethers.getContractFactory("BookRegistry");
    registry = await BookRegistry.deploy();
    await registry.waitForDeployment();
  });

  // ===========================================================
  //  createBook
  // ===========================================================

  describe("createBook", function () {
    it("registra un libro y asigna al creador como propietario", async function () {
      await registry.connect(user1).createBook(1, "jOJOs Bizarre Adventure", "Epica");

      const book = await registry.getBookById(1);
      expect(book.id_).to.equal(1n);
      expect(book.title).to.equal("jOJOs Bizarre Adventure");
      expect(book.description).to.equal("Epica");
      expect(book.owner).to.equal(user1.address);
    });

    it("falla si se intenta crear un libro con un ID ya existente", async function () {
      await registry.connect(user1).createBook(1, "A", "B");

      await expect(
        registry.connect(user2).createBook(1, "C", "D")
      ).to.be.revertedWith("Book ID already exists");
    });

    it("emite el evento BookCreated con el ID y owner correctos", async function () {
      await expect(registry.connect(user1).createBook(2, "Dune", "Ciencia ficción"))
        .to.emit(registry, "BookCreated")
        .withArgs(2n, user1.address);
    });

    it("permite crear múltiples libros con distintos IDs", async function () {
      await registry.connect(user1).createBook(10, "Libro A", "Desc A");
      await registry.connect(user1).createBook(20, "Libro B", "Desc B");

      const bookA = await registry.getBookById(10);
      const bookB = await registry.getBookById(20);

      expect(bookA.title).to.equal("Libro A");
      expect(bookB.title).to.equal("Libro B");
    });
  });

  // ===========================================================
  //  updateBook
  // ===========================================================

  describe("updateBook", function () {
    beforeEach(async function () {
      // Libro base para los tests de update
      await registry.connect(user1).createBook(3, "pAChanga", "Dijo la changa");
    });

    it("el propietario puede actualizar título y descripción", async function () {
      await registry.connect(user1).updateBook(3, "Pa la casa", "Dijo alejandra");

      const book = await registry.getBookById(3);
      expect(book.title).to.equal("Pa la casa");
      expect(book.description).to.equal("Dijo alejandra");
    });

    it("un no-propietario no puede actualizar el libro", async function () {
      await expect(
        registry.connect(user2).updateBook(3, "X", "Y")
      ).to.be.revertedWith("Not the owner");
    });

    it("falla al intentar actualizar un libro que no existe", async function () {
      await expect(
        registry.connect(user1).updateBook(999, "X", "Y")
      ).to.be.revertedWith("Book does not exist");
    });

    it("emite el evento BookUpdated con el nuevo título", async function () {
      await expect(registry.connect(user1).updateBook(3, "Emi", "tido"))
        .to.emit(registry, "BookUpdated")
        .withArgs(3n, "Emi");
    });
  });

  // ===========================================================
  //  transferBook
  // ===========================================================

  describe("transferBook", function () {
    beforeEach(async function () {
      await registry.connect(user1).createBook(4, "Libro transferible", "no es transferible");
    });

    it("el propietario puede transferir la propiedad a otra dirección", async function () {
      await registry.connect(user1).transferBook(4, user2.address);

      const book = await registry.getBookById(4);
      expect(book.owner).to.equal(user2.address);
    });

    it("un no-propietario no puede transferir el libro", async function () {
      await expect(
        registry.connect(user2).transferBook(4, owner.address)
      ).to.be.revertedWith("Not the owner");
    });

    it("falla si el nuevo propietario es la dirección cero", async function () {
      await expect(
        registry.connect(user1).transferBook(4, ethers.ZeroAddress)
      ).to.be.revertedWith("Invalid new owner");
    });

    it("emite el evento BookTransferred con los addresses correctos", async function () {
      await expect(registry.connect(user1).transferBook(4, user2.address))
        .to.emit(registry, "BookTransferred")
        .withArgs(4n, user1.address, user2.address);
    });

    it("después de transferir, el anterior dueño ya no puede actualizar", async function () {
      await registry.connect(user1).transferBook(4, user2.address);

      await expect(
        registry.connect(user1).updateBook(4, "Intento", "Bloqueado")
      ).to.be.revertedWith("Not the owner");
    });
  });

  // ===========================================================
  //  getBookById 
  // ===========================================================

  describe("getBookById", function () {
    it("retorna los datos completos de un libro existente", async function () {
      await registry.connect(user1).createBook(5, "Ahi va", "mi titulo");

      const book = await registry.getBookById(5);
      expect(book.id_).to.equal(5n);
      expect(book.title).to.equal("Ahi va");
      expect(book.description).to.equal("mi titulo");
      expect(book.owner).to.equal(user1.address);
    });

    it("falla si el ID consultado no existe", async function () {
      await expect(
        registry.getBookById(404)
      ).to.be.revertedWith("Book does not exist");
    });
  });

  // ===========================================================
  //  getBooksByOwner 
  // ===========================================================

  describe("getBooksByOwner", function () {
    it("retorna todos los IDs de libros de un propietario", async function () {
      await registry.connect(user1).createBook(6, "A", "Desconocido");
      await registry.connect(user1).createBook(7, "B", "Conocido");

      const ids = await registry.getBooksByOwner(user1.address);
      expect(ids.map(id => Number(id))).to.have.members([6, 7]);
    });

    it("retorna array vacío si el usuario no tiene libros", async function () {
      const ids = await registry.getBooksByOwner(user2.address);
      expect(ids.length).to.equal(0);
    });

    it("actualiza el índice correctamente luego de una transferencia", async function () {
      await registry.connect(user1).createBook(8, "A", "Desconocido");
      await registry.connect(user1).createBook(9, "B", "Conocido");

      // Transferir el libro 8 a user2
      await registry.connect(user1).transferBook(8, user2.address);

      const user1Books = await registry.getBooksByOwner(user1.address);
      const user2Books = await registry.getBooksByOwner(user2.address);

      expect(user1Books.map(id => Number(id))).to.deep.equal([9]);
      expect(user2Books.map(id => Number(id))).to.deep.equal([8]);
    });
  });
});