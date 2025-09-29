import { PartialType, ApiPropertyOptional } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(CreateUserDto) {
  @ApiPropertyOptional({
    example: 'Juan Carlos Pérez',
    description: 'Nombre completo del usuario (opcional para actualización)',
  })
  name?: string;

  @ApiPropertyOptional({
    example: 'juan.carlos@example.com',
    description: 'Correo electrónico del usuario (opcional para actualización)',
  })
  email?: string;

  @ApiPropertyOptional({
    example: 'Senior Developer',
    description: 'Rol del usuario (opcional para actualización)',
  })
  role?: string;
}
