import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
  Inject,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { FindAllUsersDto } from './dto/find-all-users.dto';
import { User } from './entities/user.entity';
import { TextNormalizer } from '../../common/utils/text-normalizer.util';
import { v4 as uuidv4 } from 'uuid';

export interface PaginatedUsers {
  users: User[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private users: User[] = [
    new User({
      id: '1',
      name: 'Juan Pérez',
      email: 'juan.perez@example.com',
      role: 'Developer',
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-01'),
    }),
    new User({
      id: '2',
      name: 'María González',
      email: 'maria.gonzalez@example.com',
      role: 'Designer',
      createdAt: new Date('2024-01-02'),
      updatedAt: new Date('2024-01-02'),
    }),
  ];

  constructor(
    @InjectRepository(User)
    @Optional()
    private readonly userRepository?: Repository<User>,
  ) {
    if (this.userRepository) {
      this.logger.log('✅ PostgreSQL disponible - usando repositorio');
    } else {
      this.logger.warn(
        '⚠️  PostgreSQL no disponible - usando fallback in-memory',
      );
    }
  }

  async create(createUserDto: CreateUserDto): Promise<User> {
    this.logger.log(`Creando usuario: ${createUserDto.name}`);

    try {
      if (this.userRepository) {
        // Usar PostgreSQL
        const existingUser = await this.userRepository.findOne({
          where: { email: createUserDto.email },
        });
        if (existingUser) {
          throw new ConflictException({
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'Ya existe un usuario con este email',
          });
        }

        const newUser = this.userRepository.create(createUserDto);
        const savedUser = await this.userRepository.save(newUser);
        this.logger.log(`Usuario creado en PostgreSQL: ${savedUser.id}`);
        return savedUser;
      }
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      this.logger.warn(
        `Error en PostgreSQL, usando fallback: ${error.message}`,
      );
    }

    // Fallback in-memory
    const existingUser = this.users.find(
      (user) => user.email === createUserDto.email,
    );
    if (existingUser) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Ya existe un usuario con este email',
      });
    }

    const newUser = new User({
      id: uuidv4(),
      ...createUserDto,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    this.users.push(newUser);
    this.logger.log(`Usuario creado en fallback in-memory: ${newUser.id}`);
    return newUser;
  }

  async findAll(query: FindAllUsersDto): Promise<PaginatedUsers> {
    this.logger.log(`Buscando usuarios con filtros: ${JSON.stringify(query)}`);

    const page = query.page || 1;
    const limit = query.limit || 10;

    try {
      if (this.userRepository) {
        // Usar PostgreSQL
        const whereConditions: any = {};

        if (query.search) {
          const normalizedSearch = TextNormalizer.normalize(query.search);
          whereConditions.name = Like(`%${normalizedSearch}%`);
        }

        if (query.role) {
          const normalizedRole = TextNormalizer.normalize(query.role);
          whereConditions.role = Like(`%${normalizedRole}%`);
        }

        const [users, total] = await this.userRepository.findAndCount({
          where: whereConditions,
          take: limit,
          skip: (page - 1) * limit,
          order: { createdAt: 'DESC' },
        });

        const totalPages = Math.ceil(total / limit);

        return { users, total, page, limit, totalPages };
      }
    } catch (error) {
      this.logger.warn(
        `Error en PostgreSQL, usando fallback: ${error.message}`,
      );
    }

    // Fallback in-memory
    let filteredUsers = [...this.users];

    if (query.search) {
      filteredUsers = filteredUsers.filter(
        (user) =>
          TextNormalizer.matches(query.search!, user.name) ||
          (user.role && TextNormalizer.matches(query.search!, user.role)),
      );
    }

    if (query.role) {
      filteredUsers = filteredUsers.filter(
        (user) => user.role && TextNormalizer.matches(query.role!, user.role),
      );
    }

    const total = filteredUsers.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedUsers = filteredUsers.slice(startIndex, endIndex);
    const totalPages = Math.ceil(total / limit);

    return {
      users: paginatedUsers,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async findOne(id: string): Promise<User> {
    this.logger.log(`Buscando usuario por ID: ${id}`);

    try {
      if (this.userRepository) {
        // Usar PostgreSQL
        const user = await this.userRepository.findOne({ where: { id } });
        if (!user) {
          throw new NotFoundException({
            code: 'USER_NOT_FOUND',
            message: `Usuario con ID ${id} no encontrado`,
          });
        }
        return user;
      }
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      this.logger.warn(
        `Error en PostgreSQL, usando fallback: ${error.message}`,
      );
    }

    // Fallback in-memory
    const user = this.users.find((user) => user.id === id);
    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: `Usuario con ID ${id} no encontrado`,
      });
    }

    return user;
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    this.logger.log(`Actualizando usuario: ${id}`);

    const userIndex = this.users.findIndex((user) => user.id === id);
    if (userIndex === -1) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: `Usuario con ID ${id} no encontrado`,
      });
    }

    // Verificar email único si se está actualizando
    if (updateUserDto.email) {
      const existingUser = this.users.find(
        (user) => user.email === updateUserDto.email && user.id !== id,
      );
      if (existingUser) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'Ya existe un usuario con este email',
        });
      }
    }

    const updatedUser = {
      ...this.users[userIndex],
      ...updateUserDto,
      updatedAt: new Date(),
    };

    this.users[userIndex] = updatedUser;
    this.logger.log(`Usuario actualizado exitosamente: ${id}`);

    return updatedUser;
  }

  async remove(id: string): Promise<void> {
    this.logger.log(`Eliminando usuario: ${id}`);

    const userIndex = this.users.findIndex((user) => user.id === id);
    if (userIndex === -1) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: `Usuario con ID ${id} no encontrado`,
      });
    }

    this.users.splice(userIndex, 1);
    this.logger.log(`Usuario eliminado exitosamente: ${id}`);
  }

  async findByEmail(email: string): Promise<User | null> {
    this.logger.log(`Buscando usuario por email: ${email}`);

    try {
      if (this.userRepository) {
        // Usar PostgreSQL
        return await this.userRepository.findOne({ where: { email } });
      }
    } catch (error) {
      this.logger.warn(
        `Error en PostgreSQL, usando fallback: ${error.message}`,
      );
    }

    // Fallback in-memory
    return this.users.find((user) => user.email === email) || null;
  }

  async findByRole(role: string): Promise<User[]> {
    this.logger.log(`Buscando usuarios por rol: ${role}`);

    try {
      if (this.userRepository) {
        const normalizedRole = TextNormalizer.normalize(role);
        return await this.userRepository.find({
          where: { role: Like(`%${normalizedRole}%`) },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Error en PostgreSQL, usando fallback: ${error.message}`,
      );
    }

    return this.users.filter(
      (user) => user.role && TextNormalizer.matches(role, user.role),
    );
  }
}
