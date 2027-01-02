import { IsInt, IsString, Length, Matches, Min, Max } from 'class-validator';
export class TokenDto {
  @IsString() @Length(1,80) @Matches(/\S/) label!:string;
  @IsInt() @Min(1) @Max(365) days!:number;
}
