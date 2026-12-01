using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PontoBarber.Infra.Compartilhado.Orm.Migrations
{
    /// <inheritdoc />
    public partial class UnicidadeIdentidade : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "EmailIndex",
                table: "AspNetUsers");

            migrationBuilder.CreateIndex(
                name: "EmailIndex",
                table: "AspNetUsers",
                column: "NormalizedEmail",
                unique: true);

            // Telefones antigos podem estar formatados; normaliza antes de criar
            // o índice único para que "(11) 99999-9999" e "11999999999" não
            // virem duas contas com o mesmo número.
            migrationBuilder.Sql(
                @"UPDATE ""AspNetUsers""
                  SET ""PhoneNumber"" = NULLIF(regexp_replace(""PhoneNumber"", '[^0-9]', '', 'g'), '')
                  WHERE ""PhoneNumber"" IS NOT NULL;");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUsers_PhoneNumber",
                table: "AspNetUsers",
                column: "PhoneNumber",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "EmailIndex",
                table: "AspNetUsers");

            migrationBuilder.DropIndex(
                name: "IX_AspNetUsers_PhoneNumber",
                table: "AspNetUsers");

            migrationBuilder.CreateIndex(
                name: "EmailIndex",
                table: "AspNetUsers",
                column: "NormalizedEmail");
        }
    }
}
