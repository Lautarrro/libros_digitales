// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 *      Cada libro se identifica por un ID único. Solo el propietario actual
 *      puede modificar o transferir su libro. El almacenamiento es global
 *      dentro del contrato, a diferencia de la implementación en Solana (PDAs).
 */
contract BookRegistry {

    // =========================================================
    //  ESTRUCTURAS DE DATOS
    // =========================================================

  
    struct Book {
        uint256 id;
        string title;
        string description;
        address owner;
        bool exists;
    }

    // =========================================================
    //  ALMACENAMIENTO
    // =========================================================

    ///  ID del libro => datos del libro.
    mapping(uint256 => Book) private books;

    /**
     *      Owner => lista de IDs que le pertenecen.
     *      Se mantiene sincronizado en createBook y transferBook.      
     */
    mapping(address => uint256[]) private booksByOwner;

    // =========================================================
    //  EVENTOS
    // =========================================================

    /**
     *      Se emite cuando un nuevo libro es registrado.
     */
    event BookCreated(uint256 indexed id, address indexed owner);

    /**
     *      Se emite cuando el título o descripción de un libro son modificados.
     */
    event BookUpdated(uint256 indexed id, string newTitle);

    /**
     *      Se emite cuando la propiedad de un libro es transferida.
     */
    event BookTransferred(
        uint256 indexed id,
        address indexed previousOwner,
        address indexed newOwner
    );

    // =========================================================
    //  MODIFIERS
    // =========================================================

    /**
     *      Verifica que el libro exista y que quien llama sea su propietario actual.
     */
    modifier onlyOwner(uint256 bookId) {
        require(books[bookId].exists, "Book does not exist");
        require(books[bookId].owner == msg.sender, "Not the owner");
        _;
    }

    // =========================================================
    //  FUNCIONES DE ESCRITURA
    // =========================================================

    /**
     *      Registra un nuevo libro en el sistema.
     */
    function createBook(
        uint256 id,
        string memory title,
        string memory description
    ) external {
        require(!books[id].exists, "Book ID already exists");

        books[id] = Book({
            id: id,
            title: title,
            description: description,
            owner: msg.sender,
            exists: true
        });

        // Registrar el ID en el índice del propietario
        booksByOwner[msg.sender].push(id);

        emit BookCreated(id, msg.sender);
    }

    /**
     *      Actualiza el título y la descripción de un libro existente.    
     */
    function updateBook(
        uint256 id,
        string memory newTitle,
        string memory newDescription
    ) external onlyOwner(id) {
        books[id].title = newTitle;
        books[id].description = newDescription;

        emit BookUpdated(id, newTitle);
    }

    /**
     *      Transfiere la propiedad de un libro a otra dirección.
     */
    function transferBook(
        uint256 id,
        address newOwner
    ) external onlyOwner(id) {
        require(newOwner != address(0), "Invalid new owner");

        address previousOwner = books[id].owner;
        books[id].owner = newOwner;

        // Sincronizar el índice secundario
        _removeBookFromOwner(previousOwner, id);
        booksByOwner[newOwner].push(id);

        emit BookTransferred(id, previousOwner, newOwner);
    }

    // =========================================================
    //  FUNCIONES DE LECTURA 
    // =========================================================

    /**
     *      Retorna los datos completos de un libro dado su ID.
     */
    function getBookById(uint256 id)
        external
        view
        returns (
            uint256 id_,
            string memory title,
            string memory description,
            address owner
        )
    {
        require(books[id].exists, "Book does not exist");
        Book memory b = books[id];
        return (b.id, b.title, b.description, b.owner);
    }

    /**
     *      Retorna la lista de IDs de libros que pertenecen a un usuario. 
     */
    function getBooksByOwner(address owner)
        external
        view
        returns (uint256[] memory)
    {
        return booksByOwner[owner];
    }

    // =========================================================
    //  FUNCION INTERNA 
    // =========================================================

    /**
     *  Elimina un ID del array booksByOwner[owner].
     */
    function _removeBookFromOwner(address owner, uint256 id) internal {
        uint256[] storage ownerBooks = booksByOwner[owner];

        for (uint256 i = 0; i < ownerBooks.length; i++) {
            if (ownerBooks[i] == id) {
                // Swap con el último elemento y eliminar el último
                ownerBooks[i] = ownerBooks[ownerBooks.length - 1];
                ownerBooks.pop();
                break;
            }
        }
    }
}